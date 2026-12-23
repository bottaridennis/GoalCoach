/* Archivio dati in memoria usato dall'interfaccia.
 * La persistenza (copia offline e database Supabase) è gestita da sync.ts tramite GC.sync. */
(function () {
  const GC = (window.GC = window.GC || {});

  const uid = () => crypto.randomUUID();
  const f = (key, label, type, extra = {}) => ({ key, label, type, enabled: true, builtin: true, ...extra });

  // Domande iniziali dell'anamnesi sportiva (modificabili in Impostazioni).
  const ANAMNESIS = () => [
    { id: uid(), text: 'Con che frequenza ti sei allenato nella stagione appena conclusa?', type: 'choice',
      options: ['Regolare (100% circa)', 'Discontinua (75% circa)', 'Ridotta (50% circa)', 'Molto limitata (25% circa)', 'Zero (10% o meno circa)'] },
    { id: uid(), text: 'Quanti allenamenti a settimana eseguivi con la tua precedente squadra nella stagione scorsa?', type: 'choice',
      options: ['2', '3', '4', '5-6'] },
    { id: uid(), text: 'Esegui individualmente altri allenamenti oltre a quelli con la squadra?', type: 'text', options: [] }
  ];

  function defaults() {
    return {
      version: 1,
      club: { name: '', color: '#1F6F4A', logo: '' },
      anamnesis: ANAMNESIS(),
      sessions: [],
      wellness: [],
      playerLinks: [],
      teams: [{ id: uid(), name: 'Prima squadra', category: 'Senior', season: '2026/27' }],
      roles: ['Portiere', 'Difensore centrale', 'Terzino destro', 'Terzino sinistro', 'Mediano',
        'Centrocampista', 'Trequartista', 'Ala destra', 'Ala sinistra', 'Punta'],
      tests: [
        { id: uid(), name: 'Sprint 30 m', unit: 's', better: 'lower', category: 'Velocità', decimals: 2, trials: 2, aggregate: 'best',
          targets: [{ role: '', category: '', green: 4.0, yellow: 4.15 }] },
        { id: uid(), name: 'Salto CMJ', unit: 'cm', better: 'higher', category: 'Forza esplosiva', decimals: 1, trials: 3, aggregate: 'best',
          targets: [{ role: '', category: '', green: 38, yellow: 34 }] },
        { id: uid(), name: 'Yo-Yo IR1', unit: 'm', better: 'higher', category: 'Resistenza', decimals: 0 },
        { id: uid(), name: 'Peso corporeo', unit: 'kg', better: 'none', category: 'Antropometria', decimals: 1 }
      ],
      fields: {
        players: [
          f('photo', 'Foto', 'photo'),
          f('firstName', 'Nome', 'text', { required: true, locked: true }),
          f('lastName', 'Cognome', 'text', { required: true, locked: true }),
          f('number', 'Numero di maglia', 'number'),
          f('roles', 'Ruoli', 'roles'),
          f('birthDate', 'Data di nascita', 'date'),
          f('foot', 'Piede preferito', 'select', { options: ['Destro', 'Sinistro', 'Ambidestro'] }),
          f('height', 'Altezza (cm)', 'number'),
          f('weight', 'Peso (kg)', 'number', { enabled: false }),
          f('phone', 'Cellulare', 'text'),
          f('email', 'Email', 'text'),
          f('notes', 'Note', 'textarea')
        ],
        injuries: [
          f('playerId', 'Giocatore', 'player', { required: true, locked: true }),
          f('date', 'Data infortunio', 'date', { required: true, locked: true }),
          f('title', 'Titolo', 'text'),
          f('type', 'Tipo', 'select', { options: ['Muscolare', 'Traumatico', 'Articolare', 'Tendineo', 'Malattia', 'Altro'] }),
          f('bodyPart', 'Zona del corpo', 'text'),
          f('side', 'Lato', 'select', { options: ['Destro', 'Sinistro', 'Bilaterale'] }),
          f('severity', 'Gravità', 'select', { options: ['Lieve', 'Moderata', 'Grave'] }),
          f('expectedReturn', 'Rientro previsto', 'date'),
          f('returnDate', 'Rientro effettivo', 'date', { locked: true }),
          f('notes', 'Descrizione', 'textarea')
        ],
        evaluations: [
          f('playerId', 'Giocatore', 'player', { required: true, locked: true }),
          f('testId', 'Test', 'test', { required: true, locked: true }),
          f('date', 'Data', 'date', { required: true, locked: true }),
          f('value', 'Valore', 'number', { required: true, locked: true }),
          f('evaluator', 'Valutatore', 'text', { enabled: false }),
          f('conditions', 'Superficie', 'select', { options: ['Erba naturale', 'Sintetico', 'Indoor'], enabled: false }),
          f('notes', 'Note', 'textarea')
        ]
      },
      players: [],
      injuries: [],
      evaluations: [],
      criteria: [
        ['Tecnica', 'Controllo orientato'], ['Tecnica', 'Passaggio'], ['Tecnica', 'Tiro'], ['Tecnica', 'Dribbling'], ['Tecnica', 'Gioco aereo'],
        ['Tattica', 'Posizionamento'], ['Tattica', 'Lettura del gioco'], ['Tattica', 'Transizioni'], ['Tattica', 'Pressing'],
        ['Mentale', 'Concentrazione'], ['Mentale', 'Leadership'], ['Mentale', 'Reazione all\'errore']
      ].map(([group, name]) => ({ id: uid(), group, name })),
      ratings: []
    };
  }

  // Aggiunge eventuali chiavi mancanti (es. dopo un import da versione precedente).
  function migrate(d) {
    const base = defaults();
    for (const k of Object.keys(base)) if (d[k] === undefined) d[k] = base[k];
    // Versioni precedenti: la squadra era un campo obbligatorio del modulo giocatore.
    if (d.fields?.players) d.fields.players = d.fields.players.filter(x => x.key !== 'teamId');
    if (!Array.isArray(d.anamnesis)) d.anamnesis = base.anamnesis;
    for (const k of ['sessions', 'wellness', 'playerLinks']) if (!Array.isArray(d[k])) d[k] = [];
    // Nomi aggiornati con Monolith: il cellulare è sempre visibile, le note dell'infortunio sono la descrizione.
    const ph = d.fields?.players?.find(x => x.key === 'phone');
    if (ph && ph.label === 'Telefono') { ph.label = 'Cellulare'; ph.enabled = true; }
    const nt = d.fields?.injuries?.find(x => x.key === 'notes');
    if (nt && nt.label === 'Note') nt.label = 'Descrizione';
    d.club = { ...base.club, ...(d.club || {}) };
    for (const k of Object.keys(base.fields)) {
      if (!d.fields[k]) { d.fields[k] = base.fields[k]; continue; }
      // Campi predefiniti aggiunti in versioni successive (es. Foto): inseriti nella posizione prevista.
      base.fields[k].forEach((bf, i) => { if (!d.fields[k].some(x => x.key === bf.key)) d.fields[k].splice(Math.min(i, d.fields[k].length), 0, bf); });
    }
    return d;
  }

  const store = {
    // Vuoto finché l'utente non ha fatto l'accesso: i dati arrivano da sync.ts.
    data: defaults(),
    uid,
    defaults,
    migrate,
    save() {
      GC.sync?.changed();
      document.dispatchEvent(new CustomEvent('gc:change'));
    },
    // Sostituisce i dati senza considerarli una modifica locale (lettura dal server o dalla cache).
    setData(d) {
      this.data = migrate(d);
      document.dispatchEvent(new CustomEvent('gc:change'));
    },
    replace(d) { this.data = migrate(d); this.save(); },
    reset() { this.data = defaults(); this.save(); },

    upsert(coll, obj) {
      const list = this.data[coll];
      if (!obj.id) { obj.id = uid(); list.push(obj); }
      else {
        const i = list.findIndex(x => x.id === obj.id);
        if (i >= 0) list[i] = { ...list[i], ...obj }; else list.push(obj);
      }
      this.save();
      return obj;
    },
    remove(coll, id) {
      this.data[coll] = this.data[coll].filter(x => x.id !== id);
      if (coll === 'players') {
        this.data.injuries = this.data.injuries.filter(x => x.playerId !== id);
        this.data.evaluations = this.data.evaluations.filter(x => x.playerId !== id);
      }
      if (coll === 'players') {
        this.data.ratings = this.data.ratings.filter(x => x.playerId !== id);
        this.data.wellness = this.data.wellness.filter(x => x.playerId !== id);
        this.data.playerLinks = this.data.playerLinks.filter(x => x.playerId !== id);
      }
      if (coll === 'sessions') this.data.wellness = this.data.wellness.filter(x => x.sessionId !== id);
      if (coll === 'teams') {
        const gone = new Set(this.data.sessions.filter(x => x.teamId === id).map(x => x.id));
        this.data.sessions = this.data.sessions.filter(x => x.teamId !== id);
        this.data.wellness = this.data.wellness.filter(x => !gone.has(x.sessionId));
      }
      if (coll === 'tests') this.data.evaluations = this.data.evaluations.filter(x => x.testId !== id);
      this.save();
    },

    team(id) { return this.data.teams.find(t => t.id === id); },
    player(id) { return this.data.players.find(p => p.id === id); },
    test(id) { return this.data.tests.find(t => t.id === id); },
    playerName(p) { if (typeof p === 'string') p = this.player(p); return p ? `${p.lastName} ${p.firstName}` : '(eliminato)'; },
    fields(page) { return this.data.fields[page].filter(x => x.enabled); },

    /* Reparto di un ruolo, dal nome: 0 portieri, 1 difensori, 2 centrocampisti, 3 attaccanti, 4 altri. */
    roleGroup(role) {
      const r = (role || '').toLowerCase();
      if (!r) return 4;
      if (/portier|goalkeeper/.test(r)) return 0;
      if (/difens|terzin|central|braccett|libero|stopper|quinto/.test(r)) return 1;
      if (/ala|punta|attacc|centravanti|esterno d.attacco|seconda punta|falso nove/.test(r)) return 3;
      if (/centrocamp|median|regist|mezzal|trequart|intern|playmaker|incontrist|esterno/.test(r)) return 2;
      return 4;
    },
    // Ordine della rosa: per reparto (poi ruolo come in Impostazioni, poi cognome), alfabetico o per numero.
    orderPlayers(list, by = 'role') {
      const roleIdx = new Map(this.data.roles.map((r, i) => [r, i]));
      const name = (a, b) => (a.lastName || '').localeCompare(b.lastName || '', 'it') || (a.firstName || '').localeCompare(b.firstName || '', 'it');
      const num = p => (p.number == null || p.number === '' || isNaN(p.number) ? 999 : Number(p.number));
      return [...list].sort(by === 'name' ? name
        : by === 'number' ? (a, b) => num(a) - num(b) || name(a, b)
          : (a, b) => this.roleGroup(a.roles?.[0]) - this.roleGroup(b.roles?.[0])
            || (roleIdx.get(a.roles?.[0]) ?? 99) - (roleIdx.get(b.roles?.[0]) ?? 99) || name(a, b));
    },

    sortedPlayers(teamId = 'all') {
      const order = new Map(this.data.teams.map((t, i) => [t.id, i]));
      return this.data.players
        .filter(p => teamId === 'all' || p.teamId === teamId)
        .sort((a, b) => (order.get(a.teamId) ?? 99) - (order.get(b.teamId) ?? 99)
          || (a.lastName || '').localeCompare(b.lastName || '', 'it'));
    },

    /* ---------- Prove multiple e obiettivi ---------- */
    // Valore registrato da un insieme di prove: migliore (secondo la direzione del test) o media.
    aggregate(t, arr) {
      const v = arr.filter(x => x !== '' && x != null && !isNaN(x)).map(Number);
      if (!v.length) return null;
      if ((t.aggregate || 'best') === 'avg' || t.better === 'none') return +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(4);
      return t.better === 'lower' ? Math.min(...v) : Math.max(...v);
    },
    // Regola obiettivo più specifica per il giocatore: ruolo + categoria > ruolo > categoria > generale.
    targetFor(t, player) {
      const rules = t.targets || []; if (!rules.length || t.better === 'none') return null;
      const role = player?.roles?.[0] || '', cat = this.team(player?.teamId)?.category || '';
      const score = r => (r.role && r.role !== role) || (r.category && r.category !== cat) ? -1 : (r.role ? 2 : 0) + (r.category ? 1 : 0);
      return rules.map(r => [score(r), r]).filter(([s]) => s >= 0).sort((a, b) => b[0] - a[0])[0]?.[1] || null;
    },
    // 'good' | 'ok' | 'bad' | null
    status(t, value, player) {
      const r = this.targetFor(t, player); if (!r || value == null) return null;
      const lower = t.better === 'lower';
      const meets = th => th != null && th !== '' && (lower ? value <= th : value >= th);
      if (meets(r.green)) return 'good';
      if (meets(r.yellow)) return 'ok';
      return 'bad';
    },

    isActiveInjury(inj, today = GC.ui.today()) { return !inj.returnDate || inj.returnDate > today; },
    activeInjury(playerId) {
      return this.data.injuries.find(i => i.playerId === playerId && this.isActiveInjury(i));
    },

    loadDemo() {
      const d = this.data;
      let team = this.team(GC.teamId) || d.teams[0];
      if (!team) { team = { id: uid(), name: 'Prima squadra', category: 'Senior', season: '2026/27' }; d.teams.push(team); }
      const names = [['Marco', 'Bianchi', 1, ['Portiere']], ['Luca', 'Ferrari', 2, ['Terzino destro']],
        ['Andrea', 'Russo', 5, ['Difensore centrale']], ['Davide', 'Esposito', 6, ['Difensore centrale']],
        ['Matteo', 'Romano', 3, ['Terzino sinistro', 'Ala sinistra']], ['Simone', 'Colombo', 8, ['Centrocampista', 'Mediano']],
        ['Federico', 'Ricci', 10, ['Trequartista']], ['Alessio', 'Marino', 7, ['Ala destra']],
        ['Giorgio', 'Greco', 11, ['Ala sinistra']], ['Riccardo', 'Conti', 9, ['Punta']]];
      const dates = ['2026-08-20', '2026-10-15', '2026-12-10'];
      const base = { s: [4.15, 0.18], cm: [38, 5], m: [1640, 260], kg: [74, 6] };
      names.forEach(([firstName, lastName, number, roles], idx) => {
        const p = { id: uid(), firstName, lastName, number, roles, teamId: team.id, foot: idx % 3 ? 'Destro' : 'Sinistro' };
        d.players.push(p);
        const seed = (idx * 37) % 11 / 10;
        d.tests.forEach(t => {
          const b = base[t.unit]; if (!b) return;
          dates.forEach((date, k) => {
            let v = b[0] + (seed - 0.5) * b[1] * 2;
            if (t.better === 'lower') v -= k * 0.04 * (0.5 + seed);
            if (t.better === 'higher') v += k * b[1] * 0.25 * (0.5 + seed);
            if (t.better === 'none') v += (k - 1) * 0.4;
            d.evaluations.push({ id: uid(), playerId: p.id, testId: t.id, date, value: +v.toFixed(t.decimals) });
          });
        });
        [0, 1].forEach(k => {
          const scores = {}; d.criteria.forEach((c, ci) => { scores[c.id] = Math.max(3, Math.min(10, Math.round(5 + seed * 3 + k + ((ci * 7 + idx) % 5) - 2))); });
          d.ratings.push({ id: uid(), playerId: p.id, date: dates[k + 1], scores });
        });
        if (idx === 3) d.injuries.push({ id: uid(), playerId: p.id, date: '2026-12-08', title: 'Lesione bicipite femorale', type: 'Muscolare', bodyPart: 'Bicipite femorale', side: 'Sinistro', severity: 'Moderata', expectedReturn: '2027-01-05', notes: 'Fastidio in accelerazione durante la partita. Ecografia programmata.' });
        if (idx === 7) d.injuries.push({ id: uid(), playerId: p.id, date: '2026-09-12', title: 'Distorsione caviglia', type: 'Articolare', bodyPart: 'Caviglia', side: 'Destro', severity: 'Lieve', returnDate: '2026-09-26' });
        if (idx === 5) d.injuries.push({ id: uid(), playerId: p.id, date: '2026-10-20', title: 'Contusione coscia', type: 'Traumatico', bodyPart: 'Quadricipite', side: 'Destro', severity: 'Lieve', returnDate: '2026-10-27' });
        if (idx === 9) d.injuries.push({ id: uid(), playerId: p.id, date: '2026-11-15', title: 'Tendinopatia rotulea', type: 'Tendineo', bodyPart: 'Ginocchio', side: 'Sinistro', severity: 'Moderata', returnDate: '2026-12-02' });
      });
      // Sedute delle ultime 5 settimane (martedì, giovedì e partita la domenica) con RPE e TQR.
      const day = n => { const x = new Date(); x.setDate(x.getDate() - n); return x.toISOString().slice(0, 10); };
      const ps = d.players.filter(p => p.teamId === team.id);
      for (let n = 35; n >= 1; n--) {
        const wd = new Date(day(n) + 'T12:00:00').getDay();
        if (![0, 2, 4].includes(wd)) continue;
        const match = wd === 0, s = { id: uid(), teamId: team.id, date: day(n), kind: match ? 'Partita' : 'Allenamento', minutes: match ? 95 : 90 };
        d.sessions.push(s);
        ps.forEach((p, k) => {
          if (this.data.injuries.some(i => i.playerId === p.id && i.date <= s.date && (!i.returnDate || i.returnDate > s.date))) return;
          const r = (k * 7 + n * 3) % 5;
          d.wellness.push({ id: `${s.id}:${p.id}`, sessionId: s.id, playerId: p.id, source: k % 4 ? 'coach' : 'player',
            rpe: Math.min(10, (match ? 7 : 4) + (r % 3) + (n < 8 && k === 6 ? 2 : 0)), tqr: Math.max(6, Math.min(20, 15 + (r - 2) - (n < 4 && k === 2 ? 5 : 0))),
            minutes: match && k > 7 ? 30 + r * 5 : null });
        });
      }
      this.save();
    }
  };

  GC.store = store;
})();
