// Verifica che i dati dell'app passino nel database e tornino identici (giro completo app -> righe -> app).
// Uso: node scripts/check-mapping.ts
import { readFileSync } from 'node:fs';
import { toRows, fromRows, snapshotOf, TABLES, type ServerRows, type Rec } from '../src/mapping.ts';

const g = globalThis as unknown as { window: Rec; document: Rec; CustomEvent: unknown };
g.window = { GC: {} };
g.document = { dispatchEvent() {}, addEventListener() {} };
new Function('window', 'document', readFileSync(new URL('../src/store.js', import.meta.url), 'utf8'))(g.window, g.document);
const GC = g.window.GC as { store: Rec & { data: Rec; defaults: () => Rec; migrate: (d: Rec) => Rec; loadDemo: () => void }; teamId: string };
const S = GC.store;
GC.teamId = (S.data.teams as Rec[])[0].id as string;
S.save = () => {};
S.loadDemo();
const d = S.data;
// Casi particolari: campo personalizzato, prove multiple, foto, valutazione con note.
(d.players as Rec[])[0].custom_xyz = 'valore libero';
(d.players as Rec[])[0].photo = 'data:image/jpeg;base64,AAAA';
const ev = (d.evaluations as Rec[])[0]; ev.trials = [4.12, 4.05]; ev.notes = 'pista bagnata';

const uid = '11111111-1111-1111-1111-111111111111';
const rows = toRows(d, uid);
// Simula ciò che restituisce PostgREST: aggiunge user_id e updated_at a ogni riga.
const server = Object.fromEntries(TABLES.map(t => [t, rows[t].map(r => ({ ...JSON.parse(JSON.stringify(r)), user_id: uid, updated_at: '2026-12-21T10:00:00Z' }))])) as unknown as ServerRows;
const back = fromRows(server, S.defaults(), S.migrate);

const norm = (x: Rec) => JSON.stringify(snapshotOf(x, uid));
let ok = norm(back) === norm(d);
const counts = TABLES.map(t => `${t}=${rows[t].length}`).join(' ');
console.log(counts);
const p0 = (back.players as Rec[]).find(p => p.id === (d.players as Rec[])[0].id)!;
const e0 = (back.evaluations as Rec[]).find(e => e.id === ev.id)!;
const checks: [string, boolean][] = [
  ['campo personalizzato giocatore', p0.custom_xyz === 'valore libero'],
  ['foto giocatore', p0.photo === 'data:image/jpeg;base64,AAAA'],
  ['numero maglia numerico', typeof p0.number === 'number' || p0.number === undefined],
  ['prove multiple', JSON.stringify(e0.trials) === '[4.12,4.05]'],
  ['note valutazione', e0.notes === 'pista bagnata'],
  ['ordine dei test', JSON.stringify((back.tests as Rec[]).map(t => t.id)) === JSON.stringify((d.tests as Rec[]).map(t => t.id))],
  ['nessuna modifica fantasma dopo la lettura', norm(back) === norm(d)],
];
for (const [n, pass] of checks) { console.log(`${pass ? 'OK  ' : 'FAIL'} ${n}`); ok &&= pass; }
process.exit(ok ? 0 : 1);
