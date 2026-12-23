/* Sincronizzazione tra la copia locale (usata dall'interfaccia) e Supabase.
 *
 * - L'interfaccia lavora sempre su GC.store.data, salvata anche in cache locale per l'uso offline.
 * - Ad ogni modifica la copia locale viene confrontata con l'ultimo stato confermato dal server
 *   ("snapshot"): le righe nuove o cambiate vanno in upsert, quelle sparite in delete.
 * - Senza rete le modifiche restano in attesa e partono quando la connessione torna.
 * - Senza login non si legge nulla dal database e la cache locale viene cancellata.
 */
import type { Session } from '@supabase/supabase-js';
import { supabase, redirectUrl, isTestDb } from './supabase';

// Etichetta visibile quando l'app usa il database di test, per non confonderlo con quello vero.
if (isTestDb) document.documentElement.dataset.db = 'test';
import { TABLES, emptySnapshot, toRows, fromRows, snapshotOf, keyOf, mergeRows, type Rec, type TableName, type Snapshot, type ServerRows } from './mapping';

type Status = 'loading' | 'syncing' | 'synced' | 'pending' | 'offline' | 'error';

const CACHE_PREFIX = 'goalcoach.cache.';
const CHUNK = 50;

const GC = window.GC;
const S = GC.store;

let userId: string | null = null;
let snapshot: Snapshot = emptySnapshot();
let status: Status = 'loading';
let lastError = '';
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

/* ---------- Esecuzione in fila ----------
 * Invio e lettura toccano lo stesso snapshot: girano uno alla volta. */
let chain: Promise<unknown> = Promise.resolve();
function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  const p = chain.then(fn, fn);
  chain = p.catch(() => undefined);
  return p;
}

const errMsg = (e: unknown) => (e as { message?: string })?.message || String(e);
const isConflict = (e: unknown) => ['23503', '23505'].includes((e as { code?: string })?.code || '');

/* ---------- Invio delle modifiche ---------- */
type FlushResult = 'ok' | 'offline' | 'conflict' | 'error';

async function doFlush(): Promise<FlushResult> {
  if (!userId) return 'error';
  if (!navigator.onLine) { setStatus(pendingCount() ? 'offline' : 'synced'); return 'offline'; }
  const cur = toRows(S.data, userId);
  const upserts: Partial<Record<TableName, Rec[]>> = {};
  const deletes: Partial<Record<TableName, string[]>> = {};
  for (const t of TABLES) {
    const ids = new Set<string>();
    upserts[t] = cur[t].filter(row => { const k = keyOf(t, row); ids.add(k); return JSON.stringify(row) !== snapshot[t][k]; });
    deletes[t] = Object.keys(snapshot[t]).filter(k => !ids.has(k));
  }
  if (TABLES.every(t => !upserts[t]!.length && !deletes[t]!.length)) { setStatus('synced'); return 'ok'; }

  setStatus('syncing');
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
    return 'ok';
  } catch (e) {
    console.error('Sincronizzazione non riuscita', e);
    writeCache();
    if (!navigator.onLine) { setStatus('offline'); return 'offline'; }
    // Conflitto con modifiche fatte da un altro dispositivo: lo risolve la lettura con unione.
    if (isConflict(e)) return 'conflict';
    setStatus('error', errMsg(e));
    return 'error';
  }
}

async function flush(): Promise<boolean> {
  const r = await exclusive(doFlush);
  if (r === 'conflict') return sync();
  return r === 'ok';
}

function schedule(delay = 700) {
  window.clearTimeout(timer);
  timer = window.setTimeout(flush, delay);
}

/* ---------- Lettura dal server con unione ---------- */
async function fetchAll(): Promise<ServerRows> {
  const q = async <T extends TableName>(t: T, order?: string) => {
    let req = supabase.from(t).select('*');
    if (order) req = req.order(order);
    const { data, error } = await req;
    if (error) throw error;
    return data as unknown as ServerRows[T];
  };
  const [settings, teams, tests, criteria, players, injuries, evaluations, ratings, sessions, wellness, player_links] = await Promise.all([
    q('settings'), q('teams', 'position'), q('tests', 'position'), q('criteria', 'position'),
    q('players'), q('injuries', 'date'), q('evaluations', 'date'), q('ratings', 'date'),
    q('sessions', 'date'), q('wellness'), q('player_links'),
  ]);
  return { settings, teams, tests, criteria, players, injuries, evaluations, ratings, sessions, wellness, player_links };
}

// Mentre si scrive in un modulo non si ridisegna la pagina, altrimenti si perderebbe il testo:
// la lettura viene rimandata al giro successivo.
function userIsEditing() {
  const el = document.activeElement;
  if (document.querySelector('dialog[open]')) return true;
  if (/\/(edit|new)$|^#\/settings\/test\//.test(location.hash)) return true;
  return !!el && el.matches('input:not([type=radio]):not([type=checkbox]), textarea, select') && !!el.closest('#view');
}

async function doSync(force = false): Promise<FlushResult> {
  if (!userId) return 'error';
  if (!navigator.onLine) { setStatus(pendingCount() ? 'offline' : 'synced'); return 'offline'; }
  if (!force && userIsEditing()) return 'ok';
  const uid = userId;
  const server = await fetchAll();
  if (userId !== uid) return 'error';
  const empty = !server.settings.length && !server.teams.length && !server.players.length && !server.tests.length;
  if (empty && !Object.values(snapshot).some(t => Object.keys(t).length)) {
    // Primo accesso: si caricano i dati locali (se c'erano) oppure le impostazioni predefinite.
    if (!S.data.teams?.length) S.setData(S.defaults());
    return doFlush();
  }
  const remoteData = fromRows(server, S.defaults(), S.migrate);
  const remoteRows = toRows(remoteData, uid);
  const { rows, restored, dropped } = mergeRows(snapshot, toRows(S.data, uid), remoteRows);
  snapshot = snapshotOf(remoteData, uid);
  const merged = fromRows(rows as unknown as ServerRows, S.defaults(), S.migrate);
  // Si ridisegna solo se qualcosa è davvero cambiato.
  if (JSON.stringify(snapshotOf(merged, uid)) !== JSON.stringify(snapshotOf(S.data, uid))) S.setData(merged);
  writeCache();
  const n = (o: Partial<Record<TableName, number>>) => Object.values(o).reduce((a, b) => a + (b || 0), 0);
  if (restored.teams) GC.ui.toast(`Una squadra eliminata qui ha giocatori aggiunti da un altro dispositivo: l'ho ripristinata.`);
  else if (n(restored)) GC.ui.toast(`Ripristinati ${n(restored)} elementi ancora usati su un altro dispositivo.`);
  if (n(dropped)) GC.ui.toast(`${n(dropped)} dati non salvati: riguardavano giocatori o test eliminati da un altro dispositivo.`);
  return doFlush();
}

// Lettura + unione + invio. Se l'invio trova ancora un conflitto si riprova una volta sola.
async function sync(force = false): Promise<boolean> {
  try {
    let r = await exclusive(() => doSync(force));
    if (r === 'conflict') r = await exclusive(() => doSync(true));
    if (r === 'conflict') setStatus('error', 'Conflitto con le modifiche di un altro dispositivo');
    return r === 'ok';
  } catch (e) {
    console.error(e);
    setStatus(navigator.onLine ? 'error' : 'offline', errMsg(e) || 'Lettura non riuscita');
    return false;
  }
}

async function start(session: Session) {
  if (userId === session.user.id) return;
  userId = session.user.id;
  GC.auth = { state: 'in', email: session.user.email };
  const cached = readCache();
  // Le copie salvate da versioni precedenti non hanno le tabelle aggiunte dopo.
  if (cached) { snapshot = { ...emptySnapshot(), ...(cached.snapshot || {}) }; S.setData(cached.data); }
  else { snapshot = emptySnapshot(); S.setData(S.defaults()); }
  setStatus(cached ? (pendingCount() ? 'pending' : 'synced') : 'loading');
  GC.refresh();
  if (!navigator.onLine) { setStatus(cached ? 'offline' : 'error', 'Nessuna connessione'); return; }
  // L'unione conserva le modifiche fatte offline e porta quelle arrivate da altri dispositivi.
  await sync(true);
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
  // Scarica le modifiche fatte da altri dispositivi (unendole a quelle locali).
  refresh: () => sync(),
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
  window.addEventListener('online', () => { if (userId) sync(); });
  window.addEventListener('offline', () => { if (userId) setStatus(pendingCount() ? 'offline' : 'synced'); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') GC.sync.refresh(); });
  // Con più dispositivi collegati allo stesso account i dati si allineano ogni 30 secondi.
  window.setInterval(() => { if (userId && document.visibilityState === 'visible') sync(); }, 30000);
}
