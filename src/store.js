/* Archivio dati: tutto in localStorage (persistente nella cartella utente di Electron). */
(function () {
  const GC = (window.GC = window.GC || {});
  const KEY = 'goalcoach.data.v1';

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const f = (key, label, type, extra = {}) => ({ key, label, type, enabled: true, builtin: true, ...extra });

  function defaults() {
    return {
      version: 1,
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
          f('teamId', 'Squadra', 'team', { required: true, locked: true }),
          f('number', 'Numero di maglia', 'number'),
          f('roles', 'Ruoli', 'roles'),
          f('birthDate', 'Data di nascita', 'date'),
          f('foot', 'Piede preferito', 'select', { options: ['Destro', 'Sinistro', 'Ambidestro'] }),
          f('height', 'Altezza (cm)', 'number'),
          f('weight', 'Peso (kg)', 'number', { enabled: false }),
          f('phone', 'Telefono', 'text', { enabled: false }),
          f('notes', 'Note', 'textarea')
        ],
        injuries: [
          f('playerId', 'Giocatore', 'player', { required: true, locked: true }),
          f('date', 'Data infortunio', 'date', { required: true, locked: true }),
          f('type', 'Tipo', 'select', { options: ['Muscolare', 'Traumatico', 'Articolare', 'Tendineo', 'Malattia', 'Altro'] }),
          f('bodyPart', 'Zona del corpo', 'text'),
          f('side', 'Lato', 'select', { options: ['Destro', 'Sinistro', 'Bilaterale'] }),
          f('severity', 'Gravità', 'select', { options: ['Lieve', 'Moderata', 'Grave'] }),
          f('expectedReturn', 'Rientro previsto', 'date'),
          f('returnDate', 'Rientro effettivo', 'date', { locked: true }),
          f('notes', 'Note', 'textarea')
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

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return migrate(JSON.parse(raw));
    } catch (e) { console.error('Dati non leggibili, ripristino i predefiniti', e); }
    return defaults();
  }

  // Aggiunge eventuali chiavi mancanti (es. dopo un import da versione precedente).
  function migrate(d) {
    const base = defaults();
    for (const k of Object.keys(base)) if (d[k] === undefined) d[k] = base[k];
    for (const k of Object.keys(base.fields)) {
      if (!d.fields[k]) { d.fields[k] = base.fields[k]; continue; }
      // Campi predefiniti aggiunti in versioni successive (es. Foto): inseriti nella posizione prevista.
      base.fields[k].forEach((bf, i) => { if (!d.fields[k].some(x => x.key === bf.key)) d.fields[k].splice(Math.min(i, d.fields[k].length), 0, bf); });
    }
    return d;
  }

  const store = {
    data: load(),
    uid,
    save() {
      try { localStorage.setItem(KEY, JSON.stringify(this.data)); }
      catch (e) {
        GC.ui.toast('Memoria piena: modifica non salvata. Esporta un backup e rimuovi qualche foto.');
        throw e;
      }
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
      if (coll === 'players') this.data.ratings = this.data.ratings.filter(x => x.playerId !== id);
      if (coll === 'tests') this.data.evaluations = this.data.evaluations.filter(x => x.testId !== id);
      this.save();
    },

    team(id) { return this.data.teams.find(t => t.id === id); },
    player(id) { return this.data.players.find(p => p.id === id); },
    test(id) { return this.data.tests.find(t => t.id === id); },
    playerName(p) { if (typeof p === 'string') p = this.player(p); return p ? `${p.lastName} ${p.firstName}` : '(eliminato)'; },
    fields(page) { return this.data.fields[page].filter(x => x.enabled); },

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
        if (idx === 3) d.injuries.push({ id: uid(), playerId: p.id, date: '2026-12-08', type: 'Muscolare', bodyPart: 'Bicipite femorale', side: 'Sinistro', severity: 'Moderata', expectedReturn: '2027-01-05' });
        if (idx === 7) d.injuries.push({ id: uid(), playerId: p.id, date: '2026-09-12', type: 'Articolare', bodyPart: 'Caviglia', side: 'Destro', severity: 'Lieve', returnDate: '2026-09-26' });
      });
      this.save();
    }
  };

  GC.store = store;
})();
