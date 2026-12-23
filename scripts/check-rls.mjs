// Verifica la RLS con un client NON autenticato (solo URL + chiave anon da .env):
// ogni tabella deve restituire 0 righe e ogni inserimento deve essere rifiutato.
// Uso: node --env-file=.env scripts/check-rls.mjs
import { createClient } from '@supabase/supabase-js';

const url = process.env.VITE_SUPABASE_URL, key = process.env.VITE_SUPABASE_ANON_KEY;
if (!url || !key) { console.error('Mancano VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY'); process.exit(2); }
const sb = createClient(url, key, { auth: { persistSession: false } });

const samples = {
  settings: { roles: [] },
  teams: { name: 'rls-test' },
  tests: { name: 'rls-test', unit: 's' },
  criteria: { name: 'rls-test' },
  players: { team_id: 'x', first_name: 'a', last_name: 'b' },
  injuries: { player_id: 'x', date: '2026-01-01' },
  evaluations: { player_id: 'x', test_id: 'x', date: '2026-01-01', value: 1 },
  ratings: { player_id: 'x', date: '2026-01-01' },
  sessions: { team_id: 'x', date: '2026-01-01' },
  wellness: { id: 'x:y', session_id: 'x', player_id: 'y', rpe: 5 },
  player_links: { id: 'x', player_id: 'x', token: 'a'.repeat(43) },
};
let ok = true;
for (const [t, row] of Object.entries(samples)) {
  const sel = await sb.from(t).select('*', { count: 'exact' });
  const rows = sel.data?.length ?? 0;
  const ins = await sb.from(t).insert(row).select();
  const upd = await sb.from(t).update({ updated_at: new Date().toISOString() }).neq(t === 'settings' ? 'user_id' : 'id', '00000000-0000-0000-0000-000000000000').select();
  const del = await sb.from(t).delete().neq(t === 'settings' ? 'user_id' : 'id', '00000000-0000-0000-0000-000000000000').select();
  const pass = !sel.error && rows === 0 && (sel.count ?? 0) === 0 && !!ins.error && (upd.data?.length ?? 0) === 0 && (del.data?.length ?? 0) === 0;
  ok &&= pass;
  console.log(`${pass ? 'OK  ' : 'FAIL'} ${t.padEnd(12)} select=${rows} righe | insert: ${ins.error ? `rifiutato (${ins.error.code} ${ins.error.message})` : 'ACCETTATO'} | update=${upd.data?.length ?? 0} | delete=${del.data?.length ?? 0}`);
}
// Il modulo pubblico: un codice inesistente non deve dare dati né permettere di scrivere.
const form = await sb.rpc('wellness_form', { p_token: 'b'.repeat(43) });
const sub = await sb.rpc('wellness_submit', { p_token: 'b'.repeat(43), p_session: 'x', p_tqr: 14, p_rpe: 5 });
const rpcOk = !form.error && form.data === null && !sub.error && sub.data === false;
ok &&= rpcOk;
console.log(`${rpcOk ? 'OK  ' : 'FAIL'} modulo giocatore con codice falso: dati=${JSON.stringify(form.data)} invio=${JSON.stringify(sub.data)}${form.error ? ' ' + form.error.message : ''}${sub.error ? ' ' + sub.error.message : ''}`);
console.log(ok ? '\nTutte le tabelle sono protette.' : '\nATTENZIONE: qualche tabella non è protetta.');
process.exit(ok ? 0 : 1);
