/* Conversione tra i dati dell'app (camelCase, campi liberi) e le righe del database (snake_case, jsonb). */
import type { Json, Tables, TablesInsert } from './database.types';

export type Rec = Record<string, unknown>;
export type TableName = 'settings' | 'teams' | 'tests' | 'criteria' | 'players' | 'injuries' | 'evaluations' | 'ratings'
  | 'sessions' | 'wellness' | 'player_links';
export type Snapshot = Record<TableName, Record<string, string>>;

// Ordine di scrittura: prima i "genitori" (squadre, test) poi i "figli". Le cancellazioni al contrario.
export const TABLES: TableName[] = ['settings', 'teams', 'tests', 'criteria', 'players', 'injuries', 'evaluations', 'ratings',
  'sessions', 'wellness', 'player_links'];

export function emptySnapshot(): Snapshot {
  return Object.fromEntries(TABLES.map(t => [t, {}])) as Snapshot;
}

const json = (v: unknown) => JSON.parse(JSON.stringify(v ?? {})) as NonNullable<Json>;
const nul = <T>(v: T | '' | undefined): T | null => (v === undefined || v === '' ? null : v);

export function toRows(d: Rec, uid: string): Rows {
  const list = (k: string) => (d[k] as Rec[]) || [];
  return {
    settings: [{
      user_id: uid, roles: (d.roles as string[]) || [], fields: json(d.fields),
      club: json(d.club || {}), anamnesis: json(d.anamnesis || []),
    } satisfies TablesInsert<'settings'>],
    teams: list('teams').map((t, i) => ({
      id: t.id as string, name: t.name as string, category: nul(t.category as string), season: nul(t.season as string),
      staff: nul(t.staff as string), photo: nul(t.photo as string), position: i,
    } satisfies TablesInsert<'teams'>)),
    tests: list('tests').map((t, i) => ({
      id: t.id as string, name: t.name as string, unit: t.unit as string, category: nul(t.category as string),
      better: (t.better as string) || 'higher', decimals: Number(t.decimals ?? 1), trials: Number(t.trials || 1),
      aggregate: (t.aggregate as string) || 'best', description: nul(t.description as string), targets: json(t.targets || []), position: i,
    } satisfies TablesInsert<'tests'>)),
    criteria: list('criteria').map((c, i) => ({
      id: c.id as string, name: c.name as string, group_name: (c.group as string) || 'Generale', position: i,
    } satisfies TablesInsert<'criteria'>)),
    players: list('players').map(p => {
      const { id, teamId, firstName, lastName, number, roles, photo, ...rest } = p;
      return {
        id: id as string, team_id: teamId as string, first_name: firstName as string, last_name: lastName as string,
        number: number == null || number === '' ? null : String(number), roles: (roles as string[]) || [],
        photo: nul(photo as string), data: json(rest),
      } satisfies TablesInsert<'players'>;
    }),
    injuries: list('injuries').map(i => {
      const { id, playerId, date, returnDate, ...rest } = i;
      return { id: id as string, player_id: playerId as string, date: date as string, return_date: nul(returnDate as string), data: json(rest) } satisfies TablesInsert<'injuries'>;
    }),
    evaluations: list('evaluations').map(e => {
      const { id, playerId, testId, date, value, trials, ...rest } = e;
      const tr = trials as number[] | undefined;
      return {
        id: id as string, player_id: playerId as string, test_id: testId as string, date: date as string,
        value: Number(value), trials: tr && tr.length ? tr : null, data: json(rest),
      } satisfies TablesInsert<'evaluations'>;
    }),
    ratings: list('ratings').map(r => ({
      id: r.id as string, player_id: r.playerId as string, date: r.date as string, scores: json(r.scores), notes: nul(r.notes as string),
    } satisfies TablesInsert<'ratings'>)),
    sessions: list('sessions').map(x => ({
      id: x.id as string, team_id: x.teamId as string, date: x.date as string, kind: (x.kind as string) || 'Allenamento',
      minutes: Number(x.minutes ?? 90), notes: nul(x.notes as string),
    } satisfies TablesInsert<'sessions'>)),
    wellness: list('wellness').map(w => ({
      id: w.id as string, session_id: w.sessionId as string, player_id: w.playerId as string,
      tqr: w.tqr == null || w.tqr === '' ? null : Number(w.tqr), rpe: w.rpe == null || w.rpe === '' ? null : Number(w.rpe),
      minutes: w.minutes == null || w.minutes === '' ? null : Number(w.minutes), source: (w.source as string) || 'coach',
    } satisfies TablesInsert<'wellness'>)),
    player_links: list('playerLinks').map(l => ({
      id: l.playerId as string, player_id: l.playerId as string, token: l.token as string,
    } satisfies TablesInsert<'player_links'>)),
  };
}

export type ServerRows = {
  settings: Tables<'settings'>[]; teams: Tables<'teams'>[]; tests: Tables<'tests'>[]; criteria: Tables<'criteria'>[];
  players: Tables<'players'>[]; injuries: Tables<'injuries'>[]; evaluations: Tables<'evaluations'>[]; ratings: Tables<'ratings'>[];
  sessions: Tables<'sessions'>[]; wellness: Tables<'wellness'>[]; player_links: Tables<'player_links'>[];
};

export function fromRows(r: ServerRows, base: Rec, migrate: (d: Rec) => Rec): Rec {
  const set = r.settings[0];
  const obj = (v: unknown) => (v && typeof v === 'object' ? v as Rec : {});
  const clean = (o: Rec) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined));
  return migrate({
    version: 1,
    roles: set ? set.roles : base.roles,
    fields: set && Object.keys(obj(set.fields)).length ? set.fields : base.fields,
    club: set ? obj(set.club) : base.club,
    anamnesis: set && Array.isArray(set.anamnesis) && (set.anamnesis as unknown[]).length ? set.anamnesis : base.anamnesis,
    teams: r.teams.map(t => clean({ id: t.id, name: t.name, category: t.category, season: t.season, staff: t.staff, photo: t.photo })),
    tests: r.tests.map(t => clean({
      id: t.id, name: t.name, unit: t.unit, category: t.category, better: t.better, decimals: t.decimals,
      trials: t.trials, aggregate: t.aggregate, description: t.description, targets: t.targets,
    })),
    criteria: r.criteria.map(c => ({ id: c.id, name: c.name, group: c.group_name })),
    players: r.players.map(p => clean({
      ...obj(p.data), id: p.id, teamId: p.team_id, firstName: p.first_name, lastName: p.last_name,
      number: p.number != null && /^\d+$/.test(p.number) ? Number(p.number) : p.number,
      roles: p.roles, photo: p.photo,
    })),
    injuries: r.injuries.map(i => clean({ ...obj(i.data), id: i.id, playerId: i.player_id, date: i.date, returnDate: i.return_date })),
    evaluations: r.evaluations.map(e => clean({
      ...obj(e.data), id: e.id, playerId: e.player_id, testId: e.test_id, date: e.date,
      value: Number(e.value), trials: e.trials?.map(Number),
    })),
    ratings: r.ratings.map(x => clean({ id: x.id, playerId: x.player_id, date: x.date, scores: x.scores, notes: x.notes })),
    sessions: (r.sessions || []).map(x => clean({ id: x.id, teamId: x.team_id, date: x.date, kind: x.kind, minutes: x.minutes, notes: x.notes })),
    wellness: (r.wellness || []).map(w => clean({
      id: w.id, sessionId: w.session_id, playerId: w.player_id, tqr: w.tqr, rpe: w.rpe, minutes: w.minutes, source: w.source,
    })),
    // sent_at lo scrive solo il server (invio email): si legge ma non si rimanda indietro.
    playerLinks: (r.player_links || []).map(l => clean({ id: l.player_id, playerId: l.player_id, token: l.token, sentAt: l.sent_at })),
  });
}

export const keyOf = (t: TableName, row: Rec) => (t === 'settings' ? String(row.user_id) : String(row.id));

export function snapshotOf(d: Rec, uid: string): Snapshot {
  const rows = toRows(d, uid), snap = emptySnapshot();
  for (const t of TABLES) for (const row of rows[t]) snap[t][keyOf(t, row)] = JSON.stringify(row);
  return snap;
}


/* ---------- Unione con le modifiche di altri dispositivi ----------
 * Confronto a tre vie per ogni riga: base = ultimo stato del server visto da questo dispositivo,
 * local = dati attuali dell'app, remote = server adesso.
 * - Riga cambiata (o eliminata) qui rispetto alla base: vince la versione locale, che verrà inviata.
 * - Altrimenti vince il server: così arrivano aggiunte, modifiche ed eliminazioni fatte altrove.
 * Poi si controllano i collegamenti: un genitore eliminato qui ma ancora usato da righe del server
 * (es. una squadra a cui l'altro dispositivo ha aggiunto giocatori) viene ripristinato; le righe
 * rimaste senza genitore (es. un test registrato qui per un giocatore eliminato altrove) vengono scartate. */
export type Rows = Record<TableName, Rec[]>;
export type MergeResult = { rows: Rows; restored: Partial<Record<TableName, number>>; dropped: Partial<Record<TableName, number>> };

// figlio -> [colonna, tabella genitore]
const LINKS: [TableName, string, TableName][] = [
  ['players', 'team_id', 'teams'],
  ['injuries', 'player_id', 'players'],
  ['evaluations', 'player_id', 'players'],
  ['evaluations', 'test_id', 'tests'],
  ['ratings', 'player_id', 'players'],
  ['sessions', 'team_id', 'teams'],
  ['wellness', 'player_id', 'players'],
  ['wellness', 'session_id', 'sessions'],
  ['player_links', 'player_id', 'players'],
];

export function mergeRows(base: Snapshot, local: Rows, remote: Rows): MergeResult {
  const maps = {} as Record<TableName, Map<string, Rec>>;
  const remoteMaps = {} as Record<TableName, Map<string, Rec>>;
  for (const t of TABLES) {
    const l = new Map(local[t].map(r => [keyOf(t, r), r]));
    const r = new Map(remote[t].map(x => [keyOf(t, x), x]));
    remoteMaps[t] = r;
    const out = new Map<string, Rec>();
    for (const k of new Set([...l.keys(), ...r.keys(), ...Object.keys(base[t])])) {
      const lr = l.get(k), b = base[t][k];
      const localChanged = lr ? JSON.stringify(lr) !== b : b !== undefined;
      const pick = localChanged ? lr : r.get(k);
      if (pick) out.set(k, pick);
    }
    maps[t] = out;
  }

  const restored: MergeResult['restored'] = {}, dropped: MergeResult['dropped'] = {};
  const bump = (o: Partial<Record<TableName, number>>, t: TableName) => { o[t] = (o[t] || 0) + 1; };
  // Prima si ripristinano i genitori ancora usati (giocatori, poi squadre e test, che i giocatori ripristinati possono usare).
  for (const parent of ['sessions', 'players', 'teams', 'tests'] as TableName[]) {
    for (const [child, col, p] of LINKS) {
      if (p !== parent) continue;
      for (const row of maps[child].values()) {
        const id = String(row[col]);
        if (!maps[parent].has(id) && remoteMaps[parent].has(id)) { maps[parent].set(id, remoteMaps[parent].get(id)!); bump(restored, parent); }
      }
    }
  }
  // Poi si scartano le righe il cui genitore non esiste più da nessuna parte (dai genitori ai figli).
  for (const [child, col, parent] of LINKS) {
    for (const [k, row] of maps[child]) {
      if (!maps[parent].has(String(row[col]))) { maps[child].delete(k); bump(dropped, child); }
    }
  }

  const rows = {} as Rows;
  for (const t of TABLES) {
    const list = [...maps[t].values()];
    if ('position' in (list[0] || {})) list.sort((a, b) => Number(a.position) - Number(b.position));
    else if ('date' in (list[0] || {})) list.sort((a, b) => String(a.date).localeCompare(String(b.date)));
    rows[t] = list;
  }
  return { rows, restored, dropped };
}
