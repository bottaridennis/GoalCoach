(function () {
  const GC = window.GC, S = GC.store, U = GC.ui, { esc, icon } = U;
  const state = { mode: 'player', playerId: '', date: U.today(), team: 'all', testId: '' };

  const evalsOf = (playerId, testId) => S.data.evaluations
    .filter(e => e.playerId === playerId && (!testId || e.testId === testId))
    .sort((a, b) => a.date.localeCompare(b.date));

  function openEval(ev) {
    const fields = S.fields('evaluations');
    const isNew = !ev?.id;
    ev = ev || { playerId: state.playerId, testId: state.testId, date: state.date };
    U.openSheet({
      title: isNew ? 'Nuova valutazione' : 'Modifica valutazione',
      body: U.formHTML(fields, ev),
      submitLabel: isNew ? 'Registra valutazione' : 'Salva modifiche',
      onMount(form) {
        const sel = form.elements.testId, wrap = form.elements.value?.parentElement;
        if (!sel || !wrap) return;
        const hint = document.createElement('small'); hint.className = 'hint'; wrap.appendChild(hint);
        const upd = () => { const t = S.test(sel.value); hint.textContent = t ? `Unità di misura: ${t.unit}` : ''; };
        sel.addEventListener('change', upd); upd();
      },
      onSubmit(form) {
        const o = U.readForm(form, fields);
        const err = U.validate(o, fields); if (err) return err;
        S.upsert('evaluations', { ...ev, ...o });
        U.toast(isNew ? 'Valutazione registrata' : 'Modifiche salvate');
      },
      danger: isNew ? null : {
        label: 'Elimina', async onClick() {
          const ok = await U.confirm('Eliminare questa valutazione?');
          if (ok) { S.remove('evaluations', ev.id); U.toast('Valutazione eliminata'); }
          return ok;
        }
      }
    });
  }

  /* ---------- Prove multiple ---------- */
  const nTrials = t => Math.max(1, t.trials || 1);
  const aggLabel = t => nTrials(t) === 1 ? '' : (t.aggregate === 'avg' || t.better === 'none') ? 'Media' : 'Migliore';

  function trialInputs(t, values = [], idp) {
    const n = nTrials(t);
    if (n === 1) return `<input type="number" inputmode="decimal" step="any" name="tr" id="${idp}_0" value="${esc(values[0] ?? '')}" aria-label="${esc(t.name)} in ${esc(t.unit)}" placeholder="Valore">`;
    return `<span class="trials">${Array.from({ length: n }, (_, k) => `<label class="trial"><span>P${k + 1}</span>
      <input type="number" inputmode="decimal" step="any" name="tr" id="${idp}_${k}" value="${esc(values[k] ?? '')}" aria-label="${esc(t.name)}, prova ${k + 1} in ${esc(t.unit)}"></label>`).join('')}</span>`;
  }
  const readTrials = box => [...box.querySelectorAll('input[name=tr]')].map(i => i.value === '' ? null : Number(i.value));

  // Aggiorna l'anteprima del valore calcolato e lo stato obiettivo.
  function preview(box, t, p) {
    const out = box.querySelector('[data-result]'); if (!out) return;
    const v = S.aggregate(t, readTrials(box));
    out.innerHTML = v == null ? '' : `${nTrials(t) > 1 ? `${aggLabel(t)}: ` : ''}<strong>${U.fmtNum(v, t.decimals)} ${esc(t.unit)}</strong> ${U.statusBadge(S.status(t, v, p), true)}`;
  }

  /* ---------- Modalità: per giocatore ---------- */
  function playerTop() {
    return `<div class="toolbar">
      <select data-f="playerId" aria-label="Giocatore" class="grow">${U.playerOptions(state.playerId)}</select>
      <label class="inline-field"><span>Data</span><input type="date" data-f="date" value="${state.date}"></label>
    </div>`;
  }
  const currentPlayer = () => S.player(state.playerId)?.teamId === GC.teamId ? S.player(state.playerId) : null;

  function playerHead(p, extra = '') {
    const inj = S.activeInjury(p.id);
    return `<section class="player-head">
        ${U.avatar(p)}
        <div><h2><a class="plain-link" href="#/player/${p.id}">${esc(S.playerName(p))}</a></h2><p class="muted">${esc(S.team(p.teamId)?.name || '')}${p.roles?.length ? ', ' + esc(p.roles[0]) : ''}</p></div>
        ${inj ? `<span class="badge badge-red">Infortunato dal ${U.fmtDate(inj.date)}</span>` : ''}
        ${extra}
      </section>`;
  }

  function playerMode() {
    const p = currentPlayer(), top = playerTop();
    if (!S.sortedPlayers(GC.teamId).length) return top + U.empty('Nessun giocatore', 'Aggiungi i giocatori dalla pagina Giocatori per iniziare a valutarli.');
    if (!p) return top + U.empty('Seleziona un giocatore', 'Scegli un giocatore per inserire i risultati dei test.');
    if (!S.data.tests.length) return top + U.empty('Nessun test configurato', 'Crea i test con la loro unità di misura in Impostazioni.');

    const tests = S.data.tests.map(t => {
      const list = evalsOf(p.id, t.id), last = list[list.length - 1];
      const multi = nTrials(t) > 1;
      return `<form class="test-card${multi ? ' multi' : ''}" data-test="${t.id}">
        <div class="tc-head"><span class="tc-name">${esc(t.name)}</span>${t.category ? `<span class="tc-cat">${esc(t.category)}</span>` : ''}</div>
        <p class="tc-last">${last ? `Ultimo: <strong>${U.fmtNum(last.value, t.decimals)} ${esc(t.unit)}</strong> il ${U.fmtDate(last.date)} ${U.statusBadge(S.status(t, last.value, p), true)}` : 'Mai rilevato'}</p>
        ${multi ? `${trialInputs(t, [], 'pt_' + t.id)}
          <div class="tc-input"><span class="tc-result" data-result></span><span class="grow"></span><button class="btn btn-primary" type="submit">Salva</button></div>`
        : `<div class="tc-input">${trialInputs(t, [], 'pt_' + t.id)}<span class="unit">${esc(t.unit)}</span><button class="btn btn-primary" type="submit">Salva</button></div>
          <p class="tc-result" data-result></p>`}
      </form>`;
    }).join('');

    const hist = evalsOf(p.id).reverse();
    const rows = hist.map(e => { const t = S.test(e.testId); return t ? `<tr data-eval="${e.id}" tabindex="0">
      <td>${U.fmtDate(e.date)}</td><td>${esc(t.name)}</td>
      <td class="num">${U.fmtNum(e.value, t.decimals)} ${esc(t.unit)}${e.trials?.length > 1 ? `<small class="muted trials-note">${e.trials.map(v => U.fmtNum(v, t.decimals)).join(' / ')}</small>` : ''}</td>
      <td>${U.statusBadge(S.status(t, e.value, p), true)}</td>
      <td class="hide-sm muted">${esc(e.notes || '')}</td></tr>` : ''; }).join('');

    return top + playerHead(p, `<button class="btn btn-ghost push-right" data-full>${icon('plus')}Valutazione con note</button>`) + `
      <div class="test-grid">${tests}</div>
      <h2 class="section-title">Storico test</h2>
      ${hist.length ? `<div class="table-wrap"><table class="table table-click"><thead><tr><th>Data</th><th>Test</th><th class="num">Valore</th><th>Obiettivo</th><th class="hide-sm">Note</th></tr></thead><tbody>${rows}</tbody></table></div>`
        : '<p class="muted">Ancora nessuna valutazione per questo giocatore.</p>'}`;
  }

  /* ---------- Modalità: per squadra (inserimento rapido) ---------- */
  function teamMode() {
    const t = S.test(state.testId);
    const top = `<div class="toolbar">
      <select data-f="testId" aria-label="Test" class="grow">${U.options(S.data.tests.map(x => [x.id, `${x.name} (${x.unit})${nTrials(x) > 1 ? `, ${nTrials(x)} prove` : ''}`]), state.testId, 'Seleziona test…')}</select>
      <label class="inline-field"><span>Data</span><input type="date" data-f="date" value="${state.date}"></label>
    </div>`;
    if (!t) return top + U.empty('Seleziona un test', 'Scegli il test e la data: potrai inserire il risultato di tutta la squadra in un\'unica schermata.');
    const ps = S.sortedPlayers(GC.teamId);
    if (!ps.length) return top + U.empty('Nessun giocatore', 'Non ci sono giocatori in questa squadra.');
    const multi = nTrials(t) > 1;
    const rows = ps.map(p => {
      const ex = S.data.evaluations.find(e => e.playerId === p.id && e.testId === t.id && e.date === state.date);
      const vals = ex ? (ex.trials?.length ? ex.trials : [ex.value]) : [];
      const inj = S.activeInjury(p.id);
      return `<li class="quick-row${inj ? ' is-injured' : ''}${multi ? ' multi' : ''}" data-row="${p.id}" data-eval="${ex ? ex.id : ''}" data-orig="${esc(vals.join('|'))}">
        ${U.avatar(p, 'sm')}
        <label for="q_${p.id}_0" class="qr-name">${esc(S.playerName(p))}${inj ? ' <span class="badge badge-red">Infortunato</span>' : ''}</label>
        <span class="tc-input">${trialInputs(t, vals, 'q_' + p.id)}${multi ? '' : `<span class="unit">${esc(t.unit)}</span>`}</span>
        <span class="tc-result" data-result></span>
      </li>`;
    }).join('');
    return top + `${multi ? `<p class="muted report-note">${nTrials(t)} prove per giocatore: viene registrata ${aggLabel(t) === 'Media' ? 'la media' : 'la prova migliore'}, in ${esc(t.unit)}.</p>` : ''}
      <form data-quick><ul class="quick-list">${rows}</ul>
      <div class="sticky-save"><span class="muted" data-count>Nessuna modifica</span><button class="btn btn-primary" type="submit">${icon('check')}Salva risultati</button></div></form>`;
  }

  /* ---------- Modalità: valutazione tecnico-tattica ---------- */
  const avgScores = r => { const v = S.data.criteria.map(c => r.scores?.[c.id]).filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };

  function ratingMode() {
    const p = currentPlayer(), top = playerTop();
    if (!S.sortedPlayers(GC.teamId).length) return top + U.empty('Nessun giocatore', 'Aggiungi i giocatori dalla pagina Giocatori.');
    if (!p) return top + U.empty('Seleziona un giocatore', 'Scegli un giocatore per compilare la scheda tecnico-tattica, con un voto da 1 a 10 per ogni voce.');
    if (!S.data.criteria.length) return top + U.empty('Nessuna voce configurata', 'Aggiungi le voci da valutare in Impostazioni, scheda Criteri.');
    const ex = S.data.ratings.find(r => r.playerId === p.id && r.date === state.date);
    const groups = [...new Set(S.data.criteria.map(c => c.group))];
    const scale = c => {
      const v = ex?.scores?.[c.id];
      return `<fieldset class="crit"><legend>${esc(c.name)} <output data-out="${c.id}">${v ?? '–'}</output></legend>
        <div class="scale">${Array.from({ length: 10 }, (_, k) => k + 1).map(n => `<label><input type="radio" name="c_${c.id}" value="${n}"${v === n ? ' checked' : ''}><span>${n}</span></label>`).join('')}</div></fieldset>`;
    };
    const hist = S.data.ratings.filter(r => r.playerId === p.id).sort((a, b) => b.date.localeCompare(a.date));
    return top + playerHead(p) + `
      <form data-rating class="rating-form">
        ${ex ? `<p class="muted report-note">Stai modificando la scheda del ${U.fmtDate(ex.date)}.</p>` : ''}
        <div class="rating-grid">${groups.map(g => `<section class="profile-card"><div class="section-head"><h2>${esc(g)}</h2></div>
          ${S.data.criteria.filter(c => c.group === g).map(scale).join('')}</section>`).join('')}</div>
        <div class="field rating-notes"><label for="r_notes">Note</label><textarea id="r_notes" name="notes" rows="3" placeholder="Punti di forza, aspetti da migliorare, obiettivi per il prossimo periodo">${esc(ex?.notes)}</textarea></div>
        <div class="sticky-save"><span class="muted" data-avg></span>
          <span class="row-gap">${ex ? `<button type="button" class="btn btn-danger-ghost" data-del-rating>${icon('trash')}<span class="hide-sm">Elimina</span></button>` : ''}
          <button class="btn btn-primary" type="submit">${icon('check')}Salva scheda</button></span></div>
      </form>
      <h2 class="section-title">Schede precedenti</h2>
      ${hist.length ? `<div class="table-wrap"><table class="table table-click"><thead><tr><th>Data</th><th class="num">Media</th><th class="hide-sm">Note</th></tr></thead><tbody>
        ${hist.map(r => `<tr data-rdate="${r.date}" tabindex="0"><td>${U.fmtDate(r.date)}${r.date === state.date ? ' <span class="badge badge-ok">aperta</span>' : ''}</td><td class="num strong">${U.fmtNum(avgScores(r), 1)}</td><td class="hide-sm muted">${esc((r.notes || '').slice(0, 80))}</td></tr>`).join('')}
      </tbody></table></div>` : '<p class="muted">Nessuna scheda compilata per questo giocatore.</p>'}`;
  }

  GC.pages.evaluations = {
    nav: 'data',
    back: '#/team',
    title: 'Dati giocatori',
    actions: '',
    render(view) {
      const modes = [['player', 'Test giocatore'], ['team', 'Test squadra'], ['rating', 'Tecnico-tattica']];
      view.innerHTML = `${U.dataTabs('evaluations')}<div class="segmented sub" role="tablist" aria-label="Tipo di valutazione">
          ${modes.map(([k, l]) => `<button role="tab" aria-selected="${state.mode === k}" data-mode="${k}">${l}</button>`).join('')}
        </div>
        <div data-body>${{ player: playerMode, team: teamMode, rating: ratingMode }[state.mode]()}</div>`;

      view.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => { state.mode = b.dataset.mode; GC.refresh(); }));
      view.querySelectorAll('[data-f]').forEach(s => s.addEventListener('change', () => { state[s.dataset.f] = s.value; GC.refresh(); }));

      // Test per giocatore
      const p = currentPlayer();
      view.querySelectorAll('.test-card').forEach(f => {
        const t = S.test(f.dataset.test);
        f.addEventListener('input', () => preview(f, t, p));
        f.addEventListener('submit', e => {
          e.preventDefault();
          const trials = readTrials(f).filter(v => v != null);
          if (!trials.length) { f.querySelector('input[name=tr]').focus(); return; }
          if (!state.date) return U.toast('Imposta la data');
          const rec = { playerId: state.playerId, testId: t.id, date: state.date, value: S.aggregate(t, trials) };
          if (trials.length > 1) rec.trials = trials;
          S.upsert('evaluations', rec);
          U.toast(`${t.name}: ${U.fmtNum(rec.value, t.decimals)} ${t.unit} salvato`);
        });
      });
      view.querySelector('[data-full]')?.addEventListener('click', () => openEval());
      view.querySelectorAll('tr[data-eval]').forEach(r => {
        const open = () => openEval(S.data.evaluations.find(e => e.id === r.dataset.eval));
        r.addEventListener('click', open);
        r.addEventListener('keydown', e => { if (e.key === 'Enter') open(); });
      });

      // Test per squadra
      const quick = view.querySelector('[data-quick]');
      if (quick) {
        const t = S.test(state.testId);
        const rows = [...quick.querySelectorAll('[data-row]')];
        const changed = () => rows.filter(r => readTrials(r).map(v => v ?? '').join('|').replace(/\|+$/, '') !== r.dataset.orig);
        rows.forEach(r => preview(r, t, S.player(r.dataset.row)));
        quick.addEventListener('input', e => {
          const r = e.target.closest('[data-row]'); if (r) preview(r, t, S.player(r.dataset.row));
          const n = changed().length; quick.querySelector('[data-count]').textContent = n ? `${n} da salvare` : 'Nessuna modifica';
        });
        const inputs = [...quick.querySelectorAll('input[name=tr]')];
        inputs.forEach((i, k) => i.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); (inputs[k + 1] || i).focus(); } }));
        quick.addEventListener('submit', e => {
          e.preventDefault();
          const list = changed(); if (!list.length) return U.toast('Nessuna modifica da salvare');
          if (!state.date) return U.toast('Imposta la data');
          list.forEach(r => {
            const trials = readTrials(r).filter(v => v != null);
            if (!trials.length) { if (r.dataset.eval) S.data.evaluations = S.data.evaluations.filter(x => x.id !== r.dataset.eval); return; }
            const rec = { value: S.aggregate(t, trials), trials: trials.length > 1 ? trials : undefined };
            const ex = S.data.evaluations.find(x => x.id === r.dataset.eval);
            if (ex) Object.assign(ex, rec);
            else S.data.evaluations.push({ id: S.uid(), playerId: r.dataset.row, testId: t.id, date: state.date, ...rec });
          });
          S.save(); U.toast(list.length === 1 ? "1 risultato salvato" : `${list.length} risultati salvati`);
        });
      }

      // Scheda tecnico-tattica
      const rf = view.querySelector('[data-rating]');
      if (rf) {
        const read = () => { const sc = {}; S.data.criteria.forEach(c => { const v = rf.querySelector(`input[name="c_${c.id}"]:checked`); if (v) sc[c.id] = Number(v.value); }); return sc; };
        const upd = () => {
          const sc = read(), v = Object.values(sc);
          S.data.criteria.forEach(c => { const o = rf.querySelector(`[data-out="${c.id}"]`); if (o) o.textContent = sc[c.id] ?? '–'; });
          rf.querySelector('[data-avg]').textContent = v.length ? `Media ${U.fmtNum(v.reduce((a, b) => a + b, 0) / v.length, 1)} su ${v.length} voci` : 'Nessun voto';
        };
        // Un secondo tocco sullo stesso voto lo azzera.
        rf.addEventListener('pointerdown', e => { const i = e.target.closest('label')?.querySelector('input[type=radio]'); if (i) i.dataset.was = i.checked ? '1' : ''; });
        rf.addEventListener('click', e => { const i = e.target.closest('input[type=radio]'); if (i && i.dataset.was === '1') { i.checked = false; i.dataset.was = ''; upd(); } });
        rf.addEventListener('change', upd); upd();
        rf.addEventListener('submit', e => {
          e.preventDefault();
          const scores = read();
          if (!Object.keys(scores).length) return U.toast('Assegna almeno un voto');
          if (!state.date) return U.toast('Imposta la data');
          const ex = S.data.ratings.find(r => r.playerId === state.playerId && r.date === state.date);
          S.upsert('ratings', { ...(ex || {}), playerId: state.playerId, date: state.date, scores, notes: rf.elements.notes.value.trim() });
          U.toast('Scheda tecnico-tattica salvata');
        });
        rf.querySelector('[data-del-rating]')?.addEventListener('click', async () => {
          if (!await U.confirm(`Eliminare la scheda del ${U.fmtDate(state.date)}?`)) return;
          const ex = S.data.ratings.find(r => r.playerId === state.playerId && r.date === state.date);
          S.remove('ratings', ex.id); U.toast('Scheda eliminata');
        });
        view.querySelectorAll('tr[data-rdate]').forEach(r => {
          const open = () => { state.date = r.dataset.rdate; GC.refresh(); window.scrollTo(0, 0); };
          r.addEventListener('click', open);
          r.addEventListener('keydown', e => { if (e.key === 'Enter') open(); });
        });
      }
    },
    openEval,
    selectPlayer(id, mode = 'player') { state.mode = mode; state.playerId = id; }
  };
})();
