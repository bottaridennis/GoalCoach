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
// Dati aggiunti con Monolith: società, foto squadra, anamnesi, sedute, RPE-TQR, link giocatori, allegati.
d.club = { name: 'FC Esempio', color: '#2255aa', logo: 'data:image/png;base64,BBBB' };
(d.teams as Rec[])[0].photo = 'data:image/jpeg;base64,CCCC';
const p0id = (d.players as Rec[])[0].id as string;
(d.players as Rec[])[0].anamnesis = { [(d.anamnesis as Rec[])[0].id as string]: 'Regolare (100% circa)' };
(d.sessions as Rec[]).push({ id: 'S1', teamId: (d.teams as Rec[])[0].id, date: '2026-12-22', kind: 'Allenamento', minutes: 75 });
(d.wellness as Rec[]).push({ id: 'S1:' + p0id, sessionId: 'S1', playerId: p0id, tqr: 15, rpe: 6, source: 'coach' });
(d.playerLinks as Rec[]).push({ id: p0id, playerId: p0id, token: 'x'.repeat(43) });
(d.injuries as Rec[])[0].attachments = [{ path: 'u/i/referto.pdf', name: 'referto.pdf', size: 1000, type: 'application/pdf' }];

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
  ['società (nome, colore, logo)', JSON.stringify(back.club) === JSON.stringify(d.club)],
  ['foto della squadra', (back.teams as Rec[])[0].photo === 'data:image/jpeg;base64,CCCC'],
  ['domande anamnesi e risposte', JSON.stringify(back.anamnesis) === JSON.stringify(d.anamnesis) && JSON.stringify(p0.anamnesis) === JSON.stringify((d.players as Rec[])[0].anamnesis)],
  ['seduta', JSON.stringify((back.sessions as Rec[])[0]) === JSON.stringify((d.sessions as Rec[])[0])],
  ['RPE e TQR', (back.wellness as Rec[])[0].rpe === 6 && (back.wellness as Rec[])[0].tqr === 15],
  ['link del giocatore', (back.playerLinks as Rec[])[0].token === 'x'.repeat(43)],
  ['allegati infortunio', JSON.stringify((back.injuries as Rec[]).find(i => i.id === (d.injuries as Rec[])[0].id)!.attachments) === JSON.stringify((d.injuries as Rec[])[0].attachments)],
  ['nessuna modifica fantasma dopo la lettura', norm(back) === norm(d)],
];
for (const [n, pass] of checks) { console.log(`${pass ? 'OK  ' : 'FAIL'} ${n}`); ok &&= pass; }
process.exit(ok ? 0 : 1);
