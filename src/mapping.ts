/* Conversione tra i dati dell'app (camelCase, campi liberi) e le righe del database (snake_case, jsonb). */
import type { Json, Tables, TablesInsert } from './database.types';

export type Rec = Record<string, unknown>;
export type TableName = 'settings' | 'teams' | 'tests' | 'criteria' | 'players' | 'injuries' | 'evaluations' | 'ratings';
export type Snapshot = Record<TableName, Record<string, string>>;

// Ordine di scrittura: prima i "genitori" (squadre, test) poi i "figli". Le cancellazioni al contrario.
export const TABLES: TableName[] = ['settings', 'teams', 'tests', 'criteria', 'players', 'injuries', 'evaluations', 'ratings'];

export function emptySnapshot(): Snapshot {
  return Object.fromEntries(TABLES.map(t => [t, {}])) as Snapshot;
}

const json = (v: unknown) => JSON.parse(JSON.stringify(v ?? {})) as NonNullable<Json>;
const nul = <T>(v: T | '' | undefined): T | null => (v === undefined || v === '' ? null : v);

export function toRows(d: Rec, uid: string): Record<TableName, Rec[]> {
  const list = (k: string) => (d[k] as Rec[]) || [];
  return {
    settings: [{ user_id: uid, roles: (d.roles as string[]) || [], fields: json(d.fields) } satisfies TablesInsert<'settings'>],
    teams: list('teams').map((t, i) => ({
      id: t.id as string, name: t.name as string, category: nul(t.category as string), season: nul(t.season as string),
      staff: nul(t.staff as string), position: i,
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
  };
}

export type ServerRows = {
  settings: Tables<'settings'>[]; teams: Tables<'teams'>[]; tests: Tables<'tests'>[]; criteria: Tables<'criteria'>[];
  players: Tables<'players'>[]; injuries: Tables<'injuries'>[]; evaluations: Tables<'evaluations'>[]; ratings: Tables<'ratings'>[];
};

export function fromRows(r: ServerRows, base: Rec, migrate: (d: Rec) => Rec): Rec {
  const set = r.settings[0];
  const obj = (v: unknown) => (v && typeof v === 'object' ? v as Rec : {});
  const clean = (o: Rec) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined));
  return migrate({
    version: 1,
    roles: set ? set.roles : base.roles,
    fields: set && Object.keys(obj(set.fields)).length ? set.fields : base.fields,
    teams: r.teams.map(t => clean({ id: t.id, name: t.name, category: t.category, season: t.season, staff: t.staff })),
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
  });
}

export const keyOf = (t: TableName, row: Rec) => (t === 'settings' ? String(row.user_id) : String(row.id));

export function snapshotOf(d: Rec, uid: string): Snapshot {
  const rows = toRows(d, uid), snap = emptySnapshot();
  for (const t of TABLES) for (const row of rows[t]) snap[t][keyOf(t, row)] = JSON.stringify(row);
  return snap;
}

