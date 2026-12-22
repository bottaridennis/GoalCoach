// Simula due dispositivi sullo stesso account e verifica l'unione dei dati (mergeRows).
// Uso: node scripts/check-merge.ts
import { mergeRows, snapshotOf, toRows, type Rec, type Snapshot } from '../src/mapping.ts';

const uid = 'u1';
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const base: Rec = {
  roles: ['Portiere'], fields: {},
  teams: [{ id: 'T1', name: 'Prima squadra' }, { id: 'T2', name: 'Under 19' }],
  tests: [{ id: 'X1', name: 'Sprint', unit: 's' }],
  criteria: [], ratings: [],
  players: [{ id: 'P1', teamId: 'T1', firstName: 'Luca', lastName: 'Rossi', roles: [] }],
  injuries: [],
  evaluations: [{ id: 'E1', playerId: 'P1', testId: 'X1', date: '2026-12-01', value: 4.1 }],
};
const snap: Snapshot = snapshotOf(base, uid);
let ok = true;
const check = (name: string, pass: boolean) => { console.log(`${pass ? 'OK  ' : 'FAIL'} ${name}`); ok &&= pass; };
const run = (local: Rec, remote: Rec) => mergeRows(snap, toRows(local, uid), toRows(remote, uid));
const ids = (rows: Rec[]) => rows.map(r => r.id).sort().join(',');

// 1. Il caso segnalato: qui si elimina la squadra T2 (vuota), intanto l'altro dispositivo ci aggiunge un giocatore.
{
  const local = clone(base); (local.teams as Rec[]).splice(1, 1);
  const remote = clone(base); (remote.players as Rec[]).push({ id: 'P2', teamId: 'T2', firstName: 'Marco', lastName: 'Bianchi', roles: [] });
  const m = run(local, remote);
  check('squadra eliminata qui ma usata altrove viene ripristinata', ids(m.rows.teams) === 'T1,T2' && m.restored.teams === 1);
  check('il giocatore aggiunto altrove arriva', ids(m.rows.players) === 'P1,P2');
}
// 2. Modifiche diverse sui due dispositivi: arrivano entrambe.
{
  const local = clone(base); (local.players as Rec[])[0].firstName = 'Luca M.';
  const remote = clone(base); (remote.tests as Rec[])[0].name = 'Sprint 30 m';
  const m = run(local, remote);
  check('modifica locale conservata', m.rows.players[0].first_name === 'Luca M.');
  check('modifica remota ricevuta', m.rows.tests[0].name === 'Sprint 30 m');
}
// 3. Eliminazione fatta altrove: la riga sparisce anche qui.
{
  const remote = clone(base); remote.evaluations = [];
  const m = run(clone(base), remote);
  check('eliminazione remota applicata', m.rows.evaluations.length === 0);
}
// 4. Giocatore eliminato altrove mentre qui gli si registrava un test: l'eliminazione vale anche qui e il test, rimasto orfano, viene scartato (con avviso).
{
  const local = clone(base); (local.evaluations as Rec[]).push({ id: 'E2', playerId: 'P1', testId: 'X1', date: '2026-12-20', value: 4.0 });
  const remote = clone(base); remote.players = []; remote.evaluations = [];
  const m = run(local, remote);
  check('eliminazione del giocatore fatta altrove applicata', m.rows.players.length === 0);
  check('test orfano scartato e segnalato', m.rows.evaluations.length === 0 && m.dropped.evaluations === 1);
}
// 5. Eliminazione locale di una riga non usata da nessuno: resta eliminata (verrà inviata).
{
  const local = clone(base); local.evaluations = [];
  const m = run(local, clone(base));
  check('eliminazione locale conservata', m.rows.evaluations.length === 0);
}
// 6. Stessa riga modificata su entrambi: vince la modifica di questo dispositivo, che poi la invia.
{
  const local = clone(base); (local.teams as Rec[])[0].name = 'Qui';
  const remote = clone(base); (remote.teams as Rec[])[0].name = 'Altrove';
  check('conflitto sulla stessa riga: vince la modifica locale', run(local, remote).rows.teams.find(t => t.id === 'T1')!.name === 'Qui');
}
// 7. Nessuna modifica da nessuna parte: risultato identico al server.
{
  const m = run(clone(base), clone(base));
  check('nessuna modifica: niente da cambiare', JSON.stringify(m.rows) === JSON.stringify(toRows(base, uid)) && !Object.keys(m.restored).length && !Object.keys(m.dropped).length);
}
process.exit(ok ? 0 : 1);
