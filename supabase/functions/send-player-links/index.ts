// Invia per email ai giocatori il loro link personale RPE-TQR (via Resend).
//
// Sicurezza:
// - richiede un utente autenticato (verify_jwt) e legge i dati con il SUO token: la RLS fa sì che
//   ognuno possa inviare solo i link dei propri giocatori, agli indirizzi salvati nelle loro schede;
// - testo e link dell'email li costruisce il server (APP_URL + token dal database): il client
//   sceglie solo a quali giocatori inviare, non può far partire email con contenuti arbitrari;
// - la chiave di Resend è un secret della funzione (RESEND_API_KEY), mai nel codice o nel client.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const MAX = 60; // giocatori per richiesta
const APP_URL = Deno.env.get('APP_URL') ?? 'https://dennisbottari.it/GoalCoach/';
// Indirizzo dell'app nei link: quello pubblicato, oppure l'app in locale (database di test).
const ALLOWED_APP = /^http:\/\/(localhost|127\.0\.0\.1):\d{2,5}\/(GoalCoach\/)?$/;
const MAIL_FROM = Deno.env.get('MAIL_FROM') ?? 'noreply@dennisbottari.it';
const EMAIL_RE = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/i;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
// Il nome della società va nel mittente: niente caratteri che rompono l'intestazione.
const headerSafe = (s: string) => s.replace(/[\r\n"<>]/g, '').trim().slice(0, 60);

type Skip = { id: string; reason: 'no-email' | 'bad-email' | 'no-link' | 'not-found' };

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Metodo non consentito' }, 405);

  const resendKey = Deno.env.get('RESEND_API_KEY');
  if (!resendKey) return json({ error: 'Invio email non configurato: manca RESEND_API_KEY nei secrets della funzione.' }, 503);

  let ids: string[];
  let appUrl = APP_URL;
  try {
    const body = await req.json();
    if (typeof body?.appUrl === 'string' && ALLOWED_APP.test(body.appUrl)) appUrl = body.appUrl;
    ids = Array.isArray(body?.playerIds) ? [...new Set(body.playerIds.filter((x: unknown) => typeof x === 'string' && x.length < 100))] as string[] : [];
  } catch { return json({ error: 'Richiesta non valida' }, 400); }
  if (!ids.length) return json({ error: 'Nessun giocatore indicato' }, 400);
  if (ids.length > MAX) return json({ error: `Al massimo ${MAX} giocatori per volta` }, 400);

  // Client con il token dell'utente: tutte le letture e scritture passano dalla RLS.
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  });
  const { data: { user } } = await db.auth.getUser();
  if (!user) return json({ error: 'Accesso scaduto: entra di nuovo.' }, 401);

  const [players, links, teams, settings] = await Promise.all([
    db.from('players').select('id, first_name, team_id, data').in('id', ids),
    db.from('player_links').select('player_id, token').in('player_id', ids),
    db.from('teams').select('id, name'),
    db.from('settings').select('club').maybeSingle(),
  ]);
  const err = players.error || links.error || teams.error || settings.error;
  if (err) return json({ error: err.message }, 500);

  const club = headerSafe(String((settings.data?.club as { name?: string } | null)?.name ?? '')) || 'Monolith';
  const teamName = new Map((teams.data ?? []).map(t => [t.id, t.name as string]));
  const tokenOf = new Map((links.data ?? []).map(l => [l.player_id, l.token as string]));
  const byId = new Map((players.data ?? []).map(p => [p.id, p]));

  const skipped: Skip[] = [];
  const outgoing: { id: string; email: Record<string, unknown> }[] = [];
  for (const id of ids) {
    const p = byId.get(id);
    if (!p) { skipped.push({ id, reason: 'not-found' }); continue; }
    const address = String((p.data as { email?: string } | null)?.email ?? '').trim();
    if (!address) { skipped.push({ id, reason: 'no-email' }); continue; }
    if (!EMAIL_RE.test(address)) { skipped.push({ id, reason: 'bad-email' }); continue; }
    const token = tokenOf.get(id);
    if (!token) { skipped.push({ id, reason: 'no-link' }); continue; }

    const link = `${appUrl}#/r/${token}`;
    const name = esc(String(p.first_name));
    const team = esc(teamName.get(p.team_id) ?? '');
    outgoing.push({
      id,
      email: {
        from: `${club} <${MAIL_FROM}>`,
        to: [address],
        subject: 'Il tuo link per RPE e TQR',
        text: `Ciao ${p.first_name},\n\nda questo link puoi inserire dopo ogni seduta il tuo recupero (TQR) e la fatica percepita (RPE):\n${link}\n\nIl link è personale: non condividerlo.\n\n${club}`,
        html: `<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#14213D;max-width:520px">
  <p>Ciao ${name},</p>
  <p>da questo link puoi inserire dopo ogni seduta${team ? ` di <b>${team}</b>` : ''} il tuo recupero (TQR) e la fatica percepita (RPE). Ci vuole meno di un minuto.</p>
  <p style="margin:24px 0"><a href="${esc(link)}" style="background:#1F6F4A;color:#fff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:bold;display:inline-block">Apri il modulo</a></p>
  <p style="font-size:13px;color:#5b6476">Il link è personale: non condividerlo. Se non si apre, copia questo indirizzo nel browser:<br>${esc(link)}</p>
  <p>${esc(club)}</p>
</div>`,
      },
    });
  }

  const sent: string[] = [];
  const failed: { id: string; error: string }[] = [];
  if (outgoing.length) {
    // Resend: invio in blocco, fino a 100 email per chiamata.
    const r = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(outgoing.map(o => o.email)),
    });
    if (r.ok) sent.push(...outgoing.map(o => o.id));
    else {
      const detail = await r.json().catch(() => ({})) as { message?: string };
      const msg = detail.message || `Resend ha risposto ${r.status}`;
      outgoing.forEach(o => failed.push({ id: o.id, error: msg }));
    }
  }

  if (sent.length) {
    const { error } = await db.from('player_links').update({ sent_at: new Date().toISOString() }).in('player_id', sent);
    if (error) console.error('sent_at non aggiornato', error.message);
  }
  return json({ sent, skipped, failed });
});
