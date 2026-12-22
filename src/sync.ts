/* Sincronizzazione tra la copia locale (usata dall'interfaccia) e Supabase.
 *
 * - L'interfaccia lavora sempre su GC.store.data, salvata anche in cache locale per l'uso offline.
 * - Ad ogni modifica la copia locale viene confrontata con l'ultimo stato confermato dal server
 *   ("snapshot"): le righe nuove o cambiate vanno in upsert, quelle sparite in delete.
 * - Senza rete le modifiche restano in attesa e partono quando la connessione torna.
 * - Senza login non si legge nulla dal database e la cache locale viene cancellata.
 */
import type { Session } from '@supabase/supabase-js';
import { supabase, redirectUrl } from './supabase';
import { TABLES, emptySnapshot, toRows, fromRows, snapshotOf, keyOf, type Rec, type TableName, type Snapshot, type ServerRows } from './mapping';

type Status = 'loading' | 'syncing' | 'synced' | 'pending' | 'offline' | 'error';

const CACHE_PREFIX = 'goalcoach.cache.';
const CHUNK = 50;

const GC = window.GC;
const S = GC.store;

let userId: string | null = null;
let snapshot: Snapshot = emptySnapshot();
let status: Status = 'loading';
let lastError = '';
let flushing = false;
let again = false;
let timer: number | undefined;

/* ---------- Cache locale per utente ---------- */
const cacheKey = () => CACHE_PREFIX + userId;
function writeCache() {
  if (!userId) return;
  try { localStorage.setItem(cacheKey(), JSON.stringify({ data: S.data, snapshot })); }
  catch (e) { GC.ui.toast('Memoria del dispositivo piena: la copia offline non è stata aggiornata.'); console.error(e); }
}
function readCache(): { data: Rec; snapshot: Snapshot } | null {
  try { return JSON.parse(localStorage.getItem(cacheKey()) || 'null'); } catch { return null; }
}
function clearCaches() {
  Object.keys(localStorage).filter(k => k.startsWith(CACHE_PREFIX)).forEach(k => localStorage.removeItem(k));
  localStorage.removeItem('goalcoach.data.v1');
  localStorage.removeItem('goalcoach.lastTeam');
}

/* ---------- Stato visibile ---------- */
function pendingCount() {
  if (!userId) return 0;
  const cur = snapshotOf(S.data, userId);
  let n = 0;
  for (const t of TABLES) {
    for (const k of Object.keys(cur[t])) if (cur[t][k] !== snapshot[t][k]) n++;
    for (const k of Object.keys(snapshot[t])) if (!(k in cur[t])) n++;
  }
  return n;
}

function setStatus(s: Status, err = '') {
  status = s; lastError = err;
  const el = document.getElementById('sync-status');
  if (el) {
    const n = s === 'pending' || s === 'offline' || s === 'error' ? pendingCount() : 0;
    const label: Record<Status, string> = {
      loading: 'Caricamento…', syncing: 'Salvataggio…', synced: 'Salvato online',
      pending: `${n} modifiche da salvare`, offline: `Offline: ${n} modifiche in attesa`, error: 'Errore di salvataggio',
    };
    el.textContent = label[s];
    el.dataset.state = s;
    el.title = err || label[s];
  }
  document.dispatchEvent(new CustomEvent('gc:sync', { detail: { status: s, error: err } }));
}

/* ---------- Invio delle modifiche ---------- */
async function flush(): Promise<boolean> {
  if (!userId) return false;
  if (flushing) { again = true; return false; }
  if (!navigator.onLine) { setStatus(pendingCount() ? 'offline' : 'synced'); return false; }
  const cur = toRows(S.data, userId);
  const upserts: Partial<Record<TableName, Rec[]>> = {};
  const deletes: Partial<Record<TableName, string[]>> = {};
  for (const t of TABLES) {
    const ids = new Set<string>();
    upserts[t] = cur[t].filter(row => { const k = keyOf(t, row); ids.add(k); return JSON.stringify(row) !== snapshot[t][k]; });
    deletes[t] = Object.keys(snapshot[t]).filter(k => !ids.has(k));
  }
  if (TABLES.every(t => !upserts[t]!.length && !deletes[t]!.length)) { setStatus('synced'); return true; }

  flushing = true; setStatus('syncing');
  try {
    for (const t of TABLES) {
      const rows = upserts[t]!;
      for (let i = 0; i < rows.length; i += CHUNK) {
        const { error } = await supabase.from(t).upsert(rows.slice(i, i + CHUNK) as never, { onConflict: t === 'settings' ? 'user_id' : 'id' });
        if (error) throw error;
        for (const row of rows.slice(i, i + CHUNK)) snapshot[t][keyOf(t, row)] = JSON.stringify(row);
      }
    }
    for (const t of [...TABLES].reverse()) {
      const ids = deletes[t]!;
      if (!ids.length || t === 'settings') continue;
      const { error } = await supabase.from(t).delete().in('id', ids);
      if (error) throw error;
      for (const k of ids) delete snapshot[t][k];
    }
    writeCache();
    setStatus(pendingCount() ? 'pending' : 'synced');
    return true;
  } catch (e) {
    const msg = e instanceof Error ? e.message : (e as { message?: string })?.message || String(e);
    console.error('Sincronizzazione non riuscita', e);
    writeCache();
    setStatus(navigator.onLine ? 'error' : 'offline', msg);
    return false;
  } finally {
    flushing = false;
    if (again) { again = false; schedule(); }
  }
}

function schedule(delay = 700) {
  window.clearTimeout(timer);
  timer = window.setTimeout(flush, delay);
}

/* ---------- Lettura dal server ---------- */
async function fetchAll(): Promise<ServerRows> {
  const q = async <T extends TableName>(t: T, order?: string) => {
    let req = supabase.from(t).select('*');
    if (order) req = req.order(order);
    const { data, error } = await req;
    if (error) throw error;
    return data as unknown as ServerRows[T];
  };
  const [settings, teams, tests, criteria, players, injuries, evaluations, ratings] = await Promise.all([
    q('settings'), q('teams', 'position'), q('tests', 'position'), q('criteria', 'position'),
    q('players'), q('injuries', 'date'), q('evaluations', 'date'), q('ratings', 'date'),
  ]);
  return { settings, teams, tests, criteria, players, injuries, evaluations, ratings };
}

async function pull() {
  const rows = await fetchAll();
  const empty = !rows.settings.length && !rows.teams.length && !rows.players.length && !rows.tests.length;
  if (empty) {
    // Primo accesso: si caricano i dati locali (se c'erano) oppure le impostazioni predefinite.
    if (!S.data.teams?.length) S.setData(S.defaults());
    snapshot = emptySnapshot();
    writeCache();
    await flush();
    return;
  }
  const data = fromRows(rows, S.defaults(), S.migrate);
  snapshot = snapshotOf(data, userId!);
  S.setData(data);
  writeCache();
  setStatus('synced');
}

async function start(session: Session) {
  if (userId === session.user.id) return;
  userId = session.user.id;
  GC.auth = { state: 'in', email: session.user.email };
  const cached = readCache();
  if (cached) { snapshot = cached.snapshot || emptySnapshot(); S.setData(cached.data); }
  else { snapshot = emptySnapshot(); S.setData(S.defaults()); }
  setStatus(cached ? (pendingCount() ? 'pending' : 'synced') : 'loading');
  GC.refresh();
  if (!navigator.onLine) { setStatus(cached ? 'offline' : 'error', 'Nessuna connessione'); return; }
  try {
    // Le modifiche fatte offline partono prima della lettura: se l'invio fallisce non si legge,
    // altrimenti i dati del server sovrascriverebbero quelle modifiche.
    if (cached && pendingCount() && !(await flush())) return;
    await pull();
  } catch (e) {
    console.error(e);
    setStatus('error', (e as { message?: string })?.message || 'Lettura non riuscita');
  }
}

function stop() {
  userId = null;
  snapshot = emptySnapshot();
  clearCaches();
  GC.teamId = null;
  GC.auth = { state: 'out' };
  S.setData(S.defaults());
  GC.refresh();
}

/* ---------- API usata dall'interfaccia ---------- */
GC.sync = {
  // Chiamata da store.save() dopo ogni modifica locale.
  changed() { if (!userId) return; writeCache(); setStatus(navigator.onLine ? 'pending' : 'offline'); schedule(); },
  status: () => status,
  error: () => lastError,
  flush,
  async refresh() { if (userId && navigator.onLine && !pendingCount()) { try { await pull(); } catch (e) { console.error(e); } } },
  // Link via email: solo per account già esistenti, non crea nuovi utenti.
  async signIn(email: string) {
    return supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectUrl(), shouldCreateUser: false } });
  },
  async signInWithPassword(email: string, password: string) {
    return supabase.auth.signInWithPassword({ email, password });
  },
  async setPassword(password: string) {
    return supabase.auth.updateUser({ password });
  },
  async signOut() {
    if (userId && pendingCount() && navigator.onLine) await flush();
    await supabase.auth.signOut();
    stop();
  },
};

export function startSync() {
  GC.auth = { state: 'loading' };
  supabase.auth.getSession().then(({ data }) => {
    if (data.session) start(data.session);
    else { GC.auth = { state: 'out' }; clearCaches(); GC.refresh(); }
  });
  supabase.auth.onAuthStateChange((event, session) => {
    if (session && (event === 'SIGNED_IN' || event === 'INITIAL_SESSION')) start(session);
    if (event === 'SIGNED_OUT') stop();
  });
  window.addEventListener('online', () => { if (userId) flush(); });
  window.addEventListener('offline', () => { if (userId) setStatus(pendingCount() ? 'offline' : 'synced'); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') GC.sync.refresh(); });
  window.setInterval(() => { if (userId && pendingCount()) flush(); }, 30000);
}
