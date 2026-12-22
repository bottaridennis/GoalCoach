(function () {
  const GC = window.GC, S = GC.store, U = GC.ui, { esc, icon, fmtNum } = U;
  const state = { view: 'test', team: 'all', from: '', to: '', testId: '', playerId: '', pieBy: 'type', pieMeasure: 'count' };

  const inTeam = pid => S.player(pid)?.teamId === GC.teamId;
  const inPeriod = d => (!state.from || d >= state.from) && (!state.to || d <= state.to);
  const evals = () => S.data.evaluations.filter(e => inTeam(e.playerId) && inPeriod(e.date) && S.player(e.playerId) && S.test(e.testId));

  function stats(list, t) {
    const s = [...list].sort((a, b) => a.date.localeCompare(b.date));
    const vals = s.map(e => e.value);
    const best = t.better === 'lower' ? Math.min(...vals) : t.better === 'higher' ? Math.max(...vals) : null;
    return { list: s, first: s[0].value, last: s[s.length - 1].value, lastDate: s[s.length - 1].date, best, avg: vals.reduce((a, b) => a + b, 0) / vals.length, n: vals.length, delta: s.length > 1 ? s[s.length - 1].value - s[0].value : null };
  }

  function deltaHTML(d, t) {
    if (d == null) return '<span class="muted">–</span>';
    if (Math.abs(d) < 1e-9) return `<span class="delta">= 0</span>`;
    const sign = d > 0 ? '+' : '−';
    const txt = `${sign}${fmtNum(Math.abs(d), t.decimals)}`;
    if (t.better === 'none') return `<span class="delta">${d > 0 ? '▲' : '▼'} ${txt}</span>`;
    const good = (t.better === 'higher') === (d > 0);
    return `<span class="delta ${good ? 'good' : 'bad'}">${d > 0 ? '▲' : '▼'} ${txt} <small>${good ? 'meglio' : 'peggio'}</small></span>`;
  }

  function tiles() {
    const ps = S.sortedPlayers(GC.teamId), ev = evals();
    const end = state.to || U.today();
    const inj = S.data.injuries.filter(i => inTeam(i.playerId));
    const active = inj.filter(i => S.isActiveInjury(i)).length;
    const lost = inj.reduce((sum, i) => {
      const a = state.from && state.from > i.date ? state.from : i.date;
      const bRaw = i.returnDate && i.returnDate < U.today() ? i.returnDate : U.today();
      const b = bRaw < end ? bRaw : end;
      return sum + Math.max(0, U.daysBetween(a, b));
    }, 0);
    const T = (n, l) => `<div class="tile"><strong>${n}</strong><span>${l}</span></div>`;
    return `<div class="tiles">${T(ps.length, 'giocatori')}${T(ev.length, 'valutazioni')}${T(active, 'infortuni in corso')}${T(lost, 'giorni persi per infortunio')}</div>`;
  }

  /* ---------- Classifica per test ---------- */
  function testView() {
    if (!S.data.tests.length) return U.empty('Nessun test configurato', 'Crea i test in Impostazioni.');
    if (!state.testId || !S.test(state.testId)) state.testId = S.data.tests[0].id;
    const t = S.test(state.testId);
    const by = new Map();
    evals().filter(e => e.testId === t.id).forEach(e => { if (!by.has(e.playerId)) by.set(e.playerId, []); by.get(e.playerId).push(e); });
    const rows = [...by].map(([pid, l]) => ({ p: S.player(pid), ...stats(l, t) }));
    const key = r => t.better === 'none' ? r.last : r.best;
    rows.sort((a, b) => t.better === 'lower' ? key(a) - key(b) : key(b) - key(a));
    const sel = `<div class="toolbar"><select data-f="testId" aria-label="Test" class="grow">${U.options(S.data.tests.map(x => [x.id, `${x.name} (${x.unit})`]), state.testId, null)}</select></div>`;
    if (!rows.length) return sel + U.empty('Nessun dato', `Nessuna valutazione di ${t.name} nel periodo e nella squadra selezionati.`);
    const teamAvg = rows.reduce((s, r) => s + r.last, 0) / rows.length;
    const bestLabel = t.better === 'lower' ? 'minore è meglio' : t.better === 'higher' ? 'maggiore è meglio' : 'nessun ordine di merito';
    return sel + `
      <p class="muted report-note">Unità: ${esc(t.unit)}, ${bestLabel}. Media squadra sull'ultimo valore: <strong>${fmtNum(teamAvg, t.decimals)} ${esc(t.unit)}</strong>.</p>
      <div class="table-wrap"><table class="table">
        <thead><tr><th class="num">#</th><th>Giocatore</th><th class="num">Ultimo</th>${t.better !== 'none' ? '<th class="num">Migliore</th>' : ''}<th class="num hide-sm">Media</th><th class="num hide-sm">Prove</th><th class="num">Variazione</th>${t.targets?.length && t.better !== 'none' ? '<th>Obiettivo</th>' : ''}</tr></thead>
        <tbody>${rows.map((r, i) => `<tr>
          <td class="num rank">${t.better === 'none' ? '' : i + 1}</td>
          <td><button class="link" data-player="${r.p.id}">${esc(S.playerName(r.p))}</button></td>
          <td class="num strong">${fmtNum(r.last, t.decimals)}</td>
          ${t.better !== 'none' ? `<td class="num">${fmtNum(r.best, t.decimals)}</td>` : ''}
          <td class="num hide-sm">${fmtNum(r.avg, t.decimals)}</td>
          <td class="num hide-sm">${r.n}</td>
          <td class="num">${deltaHTML(r.delta, t)}</td>${t.targets?.length && t.better !== 'none' ? `<td>${U.statusBadge(S.status(t, r.last, r.p), true)}</td>` : ''}</tr>`).join('')}</tbody>
      </table></div>
      <p class="muted small">La variazione confronta la prima e l'ultima rilevazione del periodo.</p>`;
  }

  /* ---------- Scheda giocatore ---------- */
  function playerView() {
    const sel = `<div class="toolbar"><select data-f="playerId" aria-label="Giocatore" class="grow">${U.playerOptions(state.playerId, 'Seleziona giocatore…', GC.teamId)}</select></div>`;
    const p = S.player(state.playerId)?.teamId === GC.teamId ? S.player(state.playerId) : null;
    if (!p) return sel + U.empty('Seleziona un giocatore', 'Vedrai l\'andamento di ogni test e lo storico infortuni del giocatore.');
    const ev = evals().filter(e => e.playerId === p.id);
    const cards = S.data.tests.map(t => {
      const l = ev.filter(e => e.testId === t.id); if (!l.length) return '';
      const s = stats(l, t);
      return `<article class="report-card">
        <header><h3>${esc(t.name)}</h3><span class="muted">${esc(t.category || '')}</span></header>
        <dl class="mini-stats">
          <div><dt>Ultimo</dt><dd>${fmtNum(s.last, t.decimals)} <small>${esc(t.unit)}</small></dd></div>
          ${t.better !== 'none' ? `<div><dt>Migliore</dt><dd>${fmtNum(s.best, t.decimals)} <small>${esc(t.unit)}</small></dd></div>` : ''}
          <div><dt>Variazione</dt><dd>${deltaHTML(s.delta, t)}</dd></div>
        </dl>
        ${GC.chart.lineChart(s.list, t)}
        <details><summary>Valori (${s.n})</summary><table class="table compact"><tbody>${[...s.list].reverse().map(e => `<tr><td>${U.fmtDate(e.date)}</td><td class="num">${fmtNum(e.value, t.decimals)} ${esc(t.unit)}</td></tr>`).join('')}</tbody></table></details>
      </article>`;
    }).join('');
    const inj = S.data.injuries.filter(i => i.playerId === p.id).sort((a, b) => b.date.localeCompare(a.date));
    return sel + `
      <section class="player-head">
        ${U.avatar(p)}
        <div><h2>${esc(S.playerName(p))}</h2><p class="muted">${esc(S.team(p.teamId)?.name || '')}${p.roles?.length ? ', ' + p.roles.map(esc).join(', ') : ''}</p></div>
      </section>
      ${cards ? `<div class="report-grid">${cards}</div>` : '<p class="muted">Nessuna valutazione nel periodo selezionato.</p>'}
      <h2 class="section-title">Infortuni</h2>
      ${inj.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Dal</th><th>Tipo</th><th>Zona</th><th class="num">Giorni</th></tr></thead><tbody>
        ${inj.map(i => `<tr><td>${U.fmtDate(i.date)}</td><td>${esc(i.type || '')}</td><td>${esc(i.bodyPart || '')}</td><td class="num">${Math.max(0, U.daysBetween(i.date, S.isActiveInjury(i) ? U.today() : i.returnDate))}${S.isActiveInjury(i) ? ' (in corso)' : ''}</td></tr>`).join('')}
      </tbody></table></div>` : '<p class="muted">Nessun infortunio registrato.</p>'}`;
  }

  /* ---------- Infortuni ---------- */
  function barList(title, map) {
    const e = [...map].sort((a, b) => b[1] - a[1]); if (!e.length) return '';
    const max = e[0][1];
    return `<article class="report-card"><header><h3>${esc(title)}</h3></header><ul class="bar-list">
      ${e.map(([k, v]) => `<li><span class="bl-label">${esc(k)}</span><span class="bl-track"><span class="bar" style="--w:${v / max * 100}%"></span></span><span class="num">${v}</span></li>`).join('')}</ul></article>`;
  }
  function injuryView() {
    const list = S.data.injuries.filter(i => inTeam(i.playerId) && inPeriod(i.date));
    if (!list.length) return U.empty('Nessun infortunio', 'Nessun infortunio nel periodo e nella squadra selezionati.');
    const lost = i => Math.max(0, U.daysBetween(i.date, S.isActiveInjury(i) ? U.today() : i.returnDate));
    const days = new Map();
    list.forEach(i => days.set(S.playerName(i.playerId), (days.get(S.playerName(i.playerId)) || 0) + lost(i)));

    // Grafico a torta: come si dividono gli infortuni (o i giorni persi) per la voce scelta.
    const keyOf = {
      type: i => i.type, bodyPart: i => i.bodyPart, severity: i => i.severity,
      status: i => S.isActiveInjury(i) ? 'In corso' : 'Rientrati', player: i => S.playerName(i.playerId)
    }[state.pieBy];
    const byDays = state.pieMeasure === 'days';
    const groups = list.reduce((m, i) => { const k = keyOf(i) || 'Non specificato'; return m.set(k, (m.get(k) || 0) + (byDays ? lost(i) : 1)); }, new Map());
    const seg = (name, opts, cur) => `<div class="segmented sub" role="tablist">${opts.map(([k, l]) => `<button role="tab" aria-selected="${cur === k}" data-${name}="${k}">${l}</button>`).join('')}</div>`;
    const pieCard = `<article class="report-card pie-card">
      <header><h3>${byDays ? 'Giorni persi' : 'Infortuni'} per ${{ type: 'tipo', bodyPart: 'zona del corpo', severity: 'gravità', status: 'stato', player: 'giocatore' }[state.pieBy]}</h3></header>
      <div class="pie-controls">
        ${seg('pie-by', [['type', 'Tipo'], ['bodyPart', 'Zona'], ['severity', 'Gravità'], ['status', 'Stato'], ['player', 'Giocatore']], state.pieBy)}
        <label class="inline-field"><span>Conta</span><select data-pie-measure>
          <option value="count"${byDays ? '' : ' selected'}>Numero di infortuni</option>
          <option value="days"${byDays ? ' selected' : ''}>Giorni persi</option></select></label>
      </div>
      ${[...groups.values()].some(v => v > 0)
        ? GC.chart.pie([...groups], byDays ? { unit: 'giorni', unitOne: 'giorno', total: 'giorni persi' } : { unit: 'infortuni', unitOne: 'infortunio', total: list.length === 1 ? 'infortunio' : 'infortuni' })
        : '<p class="muted">Nessun giorno perso nel periodo selezionato.</p>'}
    </article>`;
    return `<div class="report-grid">${pieCard}${barList('Giorni persi per giocatore', days)}</div>`;
  }

  /* ---------- Confronto radar ---------- */
  // Test fisici normalizzati 0–100 come percentile nella squadra (100 = migliore della squadra).
  function testScores() {
    const tests = S.data.tests.filter(t => t.better !== 'none');
    const ps = S.sortedPlayers(GC.teamId);
    const lastOf = (pid, tid) => { const l = evals().filter(e => e.playerId === pid && e.testId === tid).sort((a, b) => a.date.localeCompare(b.date)); return l.length ? l[l.length - 1].value : null; };
    const table = new Map(ps.map(p => [p.id, tests.map(t => lastOf(p.id, t.id))]));
    const pct = tests.map((t, i) => {
      const vals = ps.map(p => table.get(p.id)[i]).filter(v => v != null);
      return v => {
        if (v == null || vals.length < 2) return v == null ? null : 50;
        const worse = vals.filter(x => t.better === 'lower' ? x > v : x < v).length, same = vals.filter(x => x === v).length - 1;
        return Math.round((worse + same / 2) / (vals.length - 1) * 100);
      };
    });
    return { axes: tests.map(t => t.name), raw: table, score: pid => (table.get(pid) || []).map((v, i) => pct[i](v)), tests };
  }
  function ratingScores() {
    const crit = S.data.criteria;
    const last = pid => S.data.ratings.filter(r => r.playerId === pid && inPeriod(r.date)).sort((a, b) => b.date.localeCompare(a.date))[0];
    return { axes: crit.map(c => c.name), score: pid => { const r = last(pid); return crit.map(c => r?.scores?.[c.id] ?? null); } };
  }
  const meanOf = arrs => arrs[0]?.map((_, i) => { const v = arrs.map(a => a[i]).filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; }) || [];

  function compareView() {
    const ps = S.sortedPlayers(GC.teamId);
    const roles = [...new Set(ps.map(p => p.roles?.[0]).filter(Boolean))];
    const src = state.cmpSource || 'rating';
    const bOpts = [['team', 'Media squadra'], ...roles.map(r => ['role:' + r, 'Media ruolo: ' + r]), ...ps.filter(p => p.id !== state.playerId).map(p => ['p:' + p.id, S.playerName(p)])];
    const sel = `<div class="toolbar">
      <select data-f="cmpSource" aria-label="Dati da confrontare">${U.options([['rating', 'Valutazione tecnico-tattica'], ['tests', 'Test fisici (percentile squadra)']], src, null)}</select>
      <select data-f="playerId" aria-label="Giocatore" class="grow">${U.playerOptions(state.playerId, 'Seleziona giocatore…', GC.teamId)}</select>
      <select data-f="cmpB" aria-label="Confronta con" class="grow">${U.options(bOpts, state.cmpB || 'team', null)}</select>
    </div>`;
    const p = S.player(state.playerId)?.teamId === GC.teamId ? S.player(state.playerId) : null;
    if (!p) return sel + U.empty('Seleziona un giocatore', 'Confronta un giocatore con un compagno, con la media del suo ruolo o con la media della squadra.');
    const D = src === 'tests' ? testScores() : ratingScores();
    const b = state.cmpB || 'team';
    let bName, bVals;
    if (b.startsWith('p:')) { bName = S.playerName(b.slice(2)); bVals = D.score(b.slice(2)); }
    else {
      const pool = ps.filter(x => x.id !== p.id && (b === 'team' || x.roles?.[0] === b.slice(5)));
      bName = b === 'team' ? 'Media squadra' : 'Media ' + b.slice(5);
      bVals = meanOf(pool.map(x => D.score(x.id)).filter(a => a.some(v => v != null)));
    }
    const aVals = D.score(p.id);
    if (!aVals.some(v => v != null)) return sel + U.empty('Nessun dato', src === 'tests' ? 'Il giocatore non ha test nel periodo selezionato.' : 'Il giocatore non ha schede tecnico-tattiche nel periodo selezionato.');
    const max = src === 'tests' ? 100 : 10;
    const f = v => v == null ? '–' : fmtNum(v, src === 'tests' || Number.isInteger(v) ? 0 : 1);
    const series = [{ name: S.playerName(p), values: aVals }, { name: bName, values: bVals.length ? bVals : aVals.map(() => null) }];
    return sel + `<div class="profile-grid radar-grid">
      <div class="profile-card">${GC.chart.radar(D.axes, series, { max, fmt: f })}</div>
      <div class="profile-card"><div class="table-wrap flat"><table class="table compact">
        <thead><tr><th>${src === 'tests' ? 'Test' : 'Voce'}</th><th class="num"><span class="sw" style="background:${GC.chart.SERIES[0]}"></span>${esc(p.lastName)}</th><th class="num"><span class="sw" style="background:${GC.chart.SERIES[1]}"></span>${esc(bName)}</th><th class="num">Diff.</th></tr></thead>
        <tbody>${D.axes.map((a, i) => { const x = aVals[i], y = bVals[i], d = x != null && y != null ? x - y : null;
          return `<tr><td>${esc(a)}</td><td class="num strong">${f(x)}</td><td class="num">${f(y)}</td><td class="num">${d == null ? '–' : `<span class="delta ${d > 0 ? 'good' : d < 0 ? 'bad' : ''}">${d > 0 ? '+' : d < 0 ? '−' : ''}${f(Math.abs(d))}</span>`}</td></tr>`; }).join('')}</tbody>
      </table></div>
      <p class="muted small">${src === 'tests' ? 'Percentile nella squadra sull\'ultimo valore del periodo: 100 è il migliore della squadra, 0 il peggiore. I test senza ordine di merito (es. peso) sono esclusi.' : 'Ultima scheda del periodo, voti da 1 a 10.'}</p></div>
    </div>`;
  }

  function exportCSV() {
    const extra = S.fields('evaluations').filter(f => !['playerId', 'testId', 'date', 'value'].includes(f.key));
    const head = ['Data', 'Squadra', 'Cognome', 'Nome', 'Numero', 'Test', 'Categoria', 'Valore', 'Unità', ...extra.map(f => f.label)];
    const q = v => { const s = String(v ?? ''); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const rows = evals().sort((a, b) => a.date.localeCompare(b.date)).map(e => {
      const p = S.player(e.playerId), t = S.test(e.testId);
      return [U.fmtDate(e.date), S.team(p.teamId)?.name, p.lastName, p.firstName, p.number, t.name, t.category, String(e.value).replace('.', ','), t.unit, ...extra.map(f => e[f.key])].map(q).join(';');
    });
    U.download(`valutazioni_${U.today()}.csv`, '\uFEFF' + [head.join(';'), ...rows].join('\r\n'), 'text/csv;charset=utf-8');
  }

  GC.pages.report = {
    title: 'Report',
    actions: `<button class="btn btn-ghost" data-csv>${icon('download')}<span class="hide-xs">Esporta CSV</span></button>
      <button class="btn btn-ghost" data-print>${icon('print')}<span class="hide-xs">Stampa</span></button>`,
    render(view) {
      const body = { test: testView, player: playerView, compare: compareView, injuries: injuryView }[state.view]();
      view.innerHTML = `
        <div class="toolbar filters">
          <label class="inline-field"><span>Dal</span><input type="date" data-f="from" value="${state.from}"></label>
          <label class="inline-field"><span>Al</span><input type="date" data-f="to" value="${state.to}"></label>
        </div>
        ${tiles()}
        <div class="segmented" role="tablist" aria-label="Tipo di report">
          ${[['test', 'Classifica'], ['player', 'Giocatore'], ['compare', 'Confronto'], ['injuries', 'Infortuni']].map(([k, l]) => `<button role="tab" aria-selected="${state.view === k}" data-view="${k}">${l}</button>`).join('')}
        </div>
        <div class="report-body">${body}</div>`;
      view.querySelectorAll('[data-f]').forEach(s => s.addEventListener('change', () => { state[s.dataset.f] = s.value; GC.refresh(); }));
      view.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => { state.view = b.dataset.view; GC.refresh(); }));
      view.querySelectorAll('[data-player]').forEach(b => b.addEventListener('click', () => { state.view = 'player'; state.playerId = b.dataset.player; GC.refresh(); }));
      view.querySelectorAll('[data-pie-by]').forEach(b => b.addEventListener('click', () => { state.pieBy = b.dataset.pieBy; GC.refresh(); }));
      view.querySelector('[data-pie-measure]')?.addEventListener('change', e => { state.pieMeasure = e.target.value; GC.refresh(); });
      GC.chart.bindTips(view);
    },
    onAction(e) {
      if (e.target.closest('[data-csv]')) exportCSV();
      if (e.target.closest('[data-print]')) window.print();
    },
    stats, deltaHTML,
    showPlayer(id) { state.view = 'player'; state.playerId = id; GC.go('#/report'); GC.refresh(); }
  };
})();
