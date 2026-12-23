/* Scheda giocatore in sola lettura. I dati si modificano solo con il pulsante "Modifica". */
(function () {
  const GC = window.GC, S = GC.store, U = GC.ui, { esc, icon } = U;
  const IN_HEADER = ['photo', 'firstName', 'lastName', 'number', 'roles', 'teamId'];

  function age(iso) {
    const b = new Date(iso), t = new Date();
    let a = t.getFullYear() - b.getFullYear();
    if (t.getMonth() < b.getMonth() || (t.getMonth() === b.getMonth() && t.getDate() < b.getDate())) a--;
    return a;
  }

  function show(f, v) {
    if (v == null || v === '' || (Array.isArray(v) && !v.length)) return '<span class="muted">–</span>';
    switch (f.type) {
      case 'date': return U.fmtDate(v) + (f.key === 'birthDate' ? ` <span class="muted">(${age(v)} anni)</span>` : '');
      case 'checkbox': return v ? 'Sì' : 'No';
      case 'number': return esc(String(v).replace('.', ','));
      case 'team': return esc(S.team(v)?.name || '');
      case 'player': return esc(S.playerName(v));
      case 'roles': return v.map(esc).join(', ');
      case 'textarea': return esc(v).replace(/\n/g, '<br>');
      default: return esc(v);
    }
  }

  function testsSection(p) {
    const R = GC.pages.report;
    const done = [], missing = [];
    S.data.tests.forEach(t => {
      const l = S.data.evaluations.filter(e => e.playerId === p.id && e.testId === t.id);
      if (!l.length) return missing.push(t.name);
      const s = R.stats(l, t);
      done.push(`<article class="report-card">
        <header><h3>${esc(t.name)}</h3><span class="muted">${esc(t.category || '')}</span></header>
        <dl class="mini-stats">
          <div><dt>Ultimo, ${U.fmtDate(s.lastDate)}</dt><dd>${U.fmtNum(s.last, t.decimals)} <small>${esc(t.unit)}</small> ${U.statusBadge(S.status(t, s.last, p), true)}</dd></div>
          ${t.better !== 'none' ? `<div><dt>Migliore</dt><dd>${U.fmtNum(s.best, t.decimals)} <small>${esc(t.unit)}</small></dd></div>` : ''}
          <div><dt>Variazione</dt><dd>${R.deltaHTML(s.delta, t)}</dd></div>
        </dl>
        ${s.n > 1 ? GC.chart.lineChart(s.list, t) : '<p class="muted small">Una sola rilevazione: il grafico comparirà dalla seconda.</p>'}
      </article>`);
    });
    return `<section class="profile-section">
      <div class="section-head"><h2>Test</h2>
        <a class="btn btn-sm btn-ghost" href="#/evaluations" data-eval>${icon('plus')}Nuova valutazione</a></div>
      ${done.length ? `<div class="report-grid">${done.join('')}</div>` : '<p class="muted">Nessuna valutazione registrata.</p>'}
      ${missing.length && done.length ? `<p class="muted small">Non ancora rilevati: ${missing.map(esc).join(', ')}.</p>` : ''}
    </section>`;
  }

  /* Valutazione tecnico-tattica: ultima scheda vs media della squadra. */
  function ratingSection(p) {
    const mine = S.data.ratings.filter(r => r.playerId === p.id).sort((a, b) => a.date.localeCompare(b.date));
    const head = `<div class="section-head"><h2>Valutazione tecnico-tattica</h2><a class="btn btn-sm btn-ghost" href="#/evaluations" data-rate>${icon('plus')}Nuova scheda</a></div>`;
    if (!mine.length) return `<section class="profile-section">${head}<p class="muted">Nessuna scheda compilata.</p></section>`;
    const last = mine[mine.length - 1];
    const crit = S.data.criteria;
    // Per ogni voce: ultimo voto disponibile e quello precedente (le schede possono essere parziali).
    const hist = c => mine.filter(r => r.scores?.[c.id] != null).map(r => ({ v: r.scores[c.id], date: r.date }));
    const latest = crit.map(c => { const h = hist(c); return { cur: h[h.length - 1], prev: h[h.length - 2] }; });
    const teamLast = S.sortedPlayers(p.teamId).filter(x => x.id !== p.id)
      .map(x => S.data.ratings.filter(r => r.playerId === x.id).sort((a, b) => b.date.localeCompare(a.date))[0]).filter(Boolean);
    const teamAvg = crit.map(c => { const v = teamLast.map(r => r.scores?.[c.id]).filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; });
    const series = [{ name: p.lastName, values: latest.map(x => x.cur?.v ?? null) }];
    if (teamLast.length) series.push({ name: 'Media squadra', values: teamAvg });
    const rows = crit.map((c, i) => {
      const v = latest[i].cur?.v, pv = latest[i].prev?.v;
      const d = v != null && pv != null ? v - pv : null;
      return `<tr><td>${esc(c.name)}<span class="muted small-inline">${esc(c.group)}${latest[i].cur ? ', ' + U.fmtDate(latest[i].cur.date) : ''}</span></td>
        <td class="num strong">${v ?? '–'}</td>
        <td class="num hide-sm">${teamAvg[i] != null ? U.fmtNum(teamAvg[i], 1) : '–'}</td>
        <td class="num">${d == null ? '<span class="muted">–</span>' : d === 0 ? '=' : `<span class="delta ${d > 0 ? 'good' : 'bad'}">${d > 0 ? '▲ +' : '▼ −'}${Math.abs(d)}</span>`}</td></tr>`;
    }).join('');
    return `<section class="profile-section">${head}
      <div class="profile-grid radar-grid">
        <div class="profile-card">${GC.chart.radar(crit.map(c => c.name), series, { max: 10, fmt: v => U.fmtNum(v, Number.isInteger(v) ? 0 : 1) })}</div>
        <div class="profile-card">
          <div class="table-wrap flat"><table class="table compact"><thead><tr><th>Voce</th><th class="num">Voto</th><th class="num hide-sm">Squadra</th><th class="num">Vs voto prec.</th></tr></thead><tbody>${rows}</tbody></table></div>
          ${last.notes ? `<p class="rating-note"><strong>Note:</strong> ${esc(last.notes)}</p>` : ''}
        </div>
      </div></section>`;
  }

  /* ---------- Anamnesi sportiva ---------- */
  function anamnesisView(p) {
    const qs = S.data.anamnesis || [], a = p.anamnesis || {};
    if (!qs.length) return '';
    const answered = qs.filter(q => a[q.id]).length;
    return `<section class="profile-card anamnesis">
      <div class="section-head"><h2>📋 Anamnesi sportiva</h2><a class="btn btn-sm btn-ghost" href="#/player/${p.id}/edit#anamnesi">${icon('edit')}${answered ? 'Modifica' : 'Compila'}</a></div>
      ${answered ? `<dl class="qa-list">${qs.map(q => `<div><dt>${esc(q.text)}</dt><dd>${a[q.id] ? esc(a[q.id]).replace(/\n/g, '<br>') : '<span class="muted">Nessuna risposta</span>'}</dd></div>`).join('')}</dl>`
        : '<p class="muted">Non ancora compilata.</p>'}
    </section>`;
  }
  function anamnesisForm(p) {
    const qs = S.data.anamnesis || [], a = p.anamnesis || {};
    if (!qs.length) return '';
    return `<fieldset class="anamnesis-form" id="anamnesi"><legend>📋 Anamnesi sportiva</legend>
      ${qs.map((q, k) => q.type === 'choice'
        ? `<div class="field span-2" role="radiogroup" aria-labelledby="an_l${k}"><span class="field-label" id="an_l${k}">${esc(q.text)}</span>
            <div class="chip-opts">${q.options.map(o => `<label class="chip-opt"><input type="radio" name="an_${esc(q.id)}" value="${esc(o)}"${a[q.id] === o ? ' checked' : ''}><span>${esc(o)}</span></label>`).join('')}</div></div>`
        : `<div class="field span-2"><label for="an_${k}">${esc(q.text)}</label><textarea id="an_${k}" name="an_${esc(q.id)}" rows="3">${esc(a[q.id] || '')}</textarea></div>`).join('')}
    </fieldset>`;
  }
  const readAnamnesis = form => Object.fromEntries((S.data.anamnesis || []).map(q => {
    const el = form.elements['an_' + q.id];
    return [q.id, (el?.value ?? '').trim()];
  }).filter(([, v]) => v));

  function injuriesSection(p) {
    const list = S.data.injuries.filter(i => i.playerId === p.id).sort((a, b) => b.date.localeCompare(a.date));
    const rows = list.map(i => {
      const active = S.isActiveInjury(i);
      const days = Math.max(0, U.daysBetween(i.date, active ? U.today() : i.returnDate));
      const what = esc(i.title || [i.type, i.bodyPart, i.side].filter(Boolean).join(', ') || 'Dettagli non specificati');
      return `<li><a class="profile-inj${active ? ' is-active' : ''}" href="#/injuries/player/${p.id}">
        <span class="pi-main"><strong>${what}</strong><span class="muted">Dal ${U.fmtDate(i.date)}${active ? '' : ` al ${U.fmtDate(i.returnDate)}`}</span></span>
        <span class="badge${active ? ' badge-red' : ''}">${active ? 'In corso, ' : ''}${days} gg</span>
      </a></li>`;
    }).join('');
    return `<section class="profile-card">
      <div class="section-head"><h2>🩹 Infortuni</h2><a class="btn btn-sm btn-ghost" href="#/injuries/new/${p.id}">${icon('plus')}Registra</a></div>
      ${list.length ? `<ul class="profile-inj-list">${rows}</ul>` : '<p class="muted">Nessun infortunio registrato.</p>'}
    </section>`;
  }

  /* ---------- Modulo nella pagina (nuovo / modifica) ---------- */
  function renderForm(view, p, isNew) {
    const fields = S.fields('players');
    view.innerHTML = `
      <form id="player-form" class="profile-card edit-form" novalidate>
        <div class="section-head"><h2>${isNew ? 'Dati del nuovo giocatore' : esc(S.playerName(p))}</h2></div>
        ${U.formHTML(fields, p)}
        ${!isNew && S.data.teams.length > 1 ? `<div class="form-grid"><div class="field"><label for="f_moveTeam">Squadra</label>
          <select id="f_moveTeam" name="moveTeam">${U.options(S.data.teams.map(t => [t.id, t.name]), p.teamId, null)}</select>
          <small class="hint">Cambiala solo per spostare il giocatore in un'altra squadra.</small></div></div>` : ''}
        ${anamnesisForm(p)}
        <p class="form-error" role="alert" hidden></p>
        <div class="edit-bar">
          ${isNew ? '' : `<button type="button" class="btn btn-danger-ghost" data-delete>${icon('trash')}<span class="hide-sm">Elimina giocatore</span></button>`}
          <span class="grow"></span>
          <a class="btn btn-ghost" href="${isNew ? '#/players' : `#/player/${p.id}`}" data-discard>Annulla</a>
          <button type="submit" class="btn btn-primary">${icon('check')}${isNew ? 'Aggiungi<span class="hide-sm"> giocatore</span>' : 'Salva<span class="hide-sm"> modifiche</span>'}</button>
        </div>
      </form>`;
    const form = view.querySelector('form');
    const err = form.querySelector('.form-error');
    // Dal pulsante "Compila" dell'anamnesi si arriva direttamente alle domande.
    if (sessionStorage.getItem('monolith.focus') === 'anamnesi') { sessionStorage.removeItem('monolith.focus'); setTimeout(() => form.querySelector('#anamnesi')?.scrollIntoView({ block: 'start' })); }
    else if (window.matchMedia('(pointer: fine)').matches) form.querySelector('input, select')?.focus();
    form.addEventListener('submit', e => {
      e.preventDefault();
      const o = U.readForm(form, fields);
      const msg = U.validate(o, fields);
      if (msg) { err.textContent = msg; err.hidden = false; err.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
      const moveTo = form.elements.moveTeam?.value;
      const saved = S.upsert('players', { ...p, ...o, anamnesis: readAnamnesis(form), teamId: moveTo || p.teamId || GC.teamId });
      U.toast(isNew ? 'Giocatore aggiunto' : moveTo && moveTo !== p.teamId ? `Giocatore spostato in ${S.team(moveTo)?.name}` : 'Modifiche salvate');
      GC.go('#/player/' + saved.id);
    });
    form.querySelector('[data-delete]')?.addEventListener('click', async () => {
      const n = S.data.evaluations.filter(e => e.playerId === p.id).length + S.data.injuries.filter(i => i.playerId === p.id).length;
      if (!await U.confirm(`Eliminare ${S.playerName(p)}?${n ? ` Verranno eliminati anche ${n} tra valutazioni e infortuni.` : ''}`)) return;
      GC.drafts?.clearHash(); GC.go('#/players'); S.remove('players', p.id); U.toast('Giocatore eliminato');
    });
  }

  GC.pages.player = {
    nav: 'players',
    newTeam: null,
    back: ([id, mode]) => id === 'new' ? '#/players' : mode === 'edit' ? `#/player/${id}` : '#/players',
    title: ([id, mode]) => id === 'new' ? 'Nuovo giocatore' : mode === 'edit' ? 'Modifica giocatore' : 'Scheda giocatore',
    actions: ([id, mode]) => (id === 'new' || mode === 'edit')
      ? `<button type="submit" form="player-form" class="btn btn-primary">${icon('check')}<span class="hide-xs">Salva</span></button>`
      : S.player(id) ? `<a class="btn btn-primary" href="#/player/${id}/edit">${icon('edit')}<span class="hide-xs">Modifica</span></a>` : '',
    render(view, [id, mode]) {
      if (id === 'new') {
        return renderForm(view, { teamId: GC.teamId, roles: [] }, true);
      }
      const p = S.player(id);
      if (!p) {
        view.innerHTML = U.empty('Giocatore non trovato', 'Potrebbe essere stato eliminato.', '<a class="btn btn-primary" href="#/players">Torna alla rosa</a>');
        return;
      }
      if (mode === 'edit') return renderForm(view, p, false);

      const inj = S.activeInjury(p.id);
      const roles = p.roles || [];
      const info = S.fields('players').filter(f => !IN_HEADER.includes(f.key));
      view.innerHTML = `
        <section class="profile-hero${inj ? ' is-injured' : ''}">
          ${U.avatar(p, 'xl')}
          <div class="ph-main">
            <h2>${esc(p.lastName)} <span class="pc-first">${esc(p.firstName)}</span></h2>
            <p class="muted">${esc(S.team(p.teamId)?.name || '')}</p>
            ${roles.length ? `<span class="pc-roles"><span class="role-main">${esc(roles[0])}</span>${roles.slice(1).map(r => `<span class="role">${esc(r)}</span>`).join('')}</span>` : ''}
            ${inj ? `<span class="badge badge-red">Infortunato dal ${U.fmtDate(inj.date)}${inj.expectedReturn ? `, rientro previsto ${U.fmtDate(inj.expectedReturn)}` : ''}</span>` : '<span class="badge badge-ok">Disponibile</span>'}
          </div>
        </section>
        <div class="profile-grid">
          <section class="profile-card">
            <div class="section-head"><h2>Dati</h2></div>
            ${info.length ? `<dl class="info-list">${info.map(f => `<div class="${f.type === 'textarea' ? 'wide' : ''}"><dt>${esc(f.label)}</dt><dd>${show(f, p[f.key])}</dd></div>`).join('')}</dl>`
              : '<p class="muted">Nessun campo aggiuntivo attivo. Puoi attivarli in Impostazioni.</p>'}
          </section>
          ${injuriesSection(p)}
        </div>
        ${anamnesisView(p)}
        ${testsSection(p)}
        ${ratingSection(p)}`;

      view.querySelector('[data-eval]').addEventListener('click', e => { e.preventDefault(); GC.pages.evaluations.selectPlayer(p.id); GC.go('#/evaluations'); });
      view.querySelector('[data-rate]')?.addEventListener('click', e => { e.preventDefault(); GC.pages.evaluations.selectPlayer(p.id, 'rating'); GC.go('#/evaluations'); });
      view.querySelector('.anamnesis a')?.addEventListener('click', e => { e.preventDefault(); sessionStorage.setItem('monolith.focus', 'anamnesi'); GC.go(`#/player/${p.id}/edit`); });
      GC.chart.bindTips(view);
    }
  };
})();
