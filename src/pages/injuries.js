/* Gestione infortuni.
 * #/injuries                resoconto della squadra (disponibili/infortunati, recenti, andamento, rosa)
 * #/injuries/all            tutti gli infortuni, con ricerca e filtri
 * #/injuries/player/<id>    infortuni di un giocatore: descrizione, allegati, "segna come terminato"
 * #/injuries/new/<id>       nuovo infortunio (modulo nella pagina)
 * #/injuries/edit/<id>      modifica infortunio */
(function () {
  const GC = window.GC, S = GC.store, U = GC.ui, { esc, icon } = U;
  const state = { status: 'all', type: 'all', q: '', widget: 0 };
  const COLORS = { Disponibili: '#257de0', Infortunati: '#B3302A' };
  const MONTHS = ['Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre', 'Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio'];

  const title = i => i.title || [i.type, i.bodyPart].filter(Boolean).join(', ') || 'Infortunio';
  const details = i => [i.type, i.bodyPart, i.side, i.severity && `gravità ${i.severity.toLowerCase()}`].filter(Boolean).join(', ');
  const daysOut = i => Math.max(0, U.daysBetween(i.date, S.isActiveInjury(i) ? U.today() : i.returnDate));
  const teamPlayers = () => S.sortedPlayers(GC.teamId);
  const teamInjuries = () => { const ids = new Set(teamPlayers().map(p => p.id)); return S.data.injuries.filter(i => ids.has(i.playerId)); };
  const byDate = (a, b) => b.date.localeCompare(a.date);

  function statusBadge(i) {
    if (!S.isActiveInjury(i)) return `<span class="badge">✅ Terminato il ${U.fmtDate(i.returnDate)}</span>`;
    return `<span class="badge badge-red">In corso${i.expectedReturn ? `, rientro previsto ${U.fmtDate(i.expectedReturn)}` : ''}</span>`;
  }

  /* ---------- Resoconto squadra ---------- */
  // Stagione sportiva: da agosto a maggio. Se oggi è tra giugno e luglio vale la stagione appena conclusa.
  function season() {
    const t = new Date(), y = t.getMonth() >= 7 ? t.getFullYear() : t.getFullYear() - 1;
    return MONTHS.map((m, k) => { const mm = (7 + k) % 12, yy = y + (7 + k >= 12 ? 1 : 0); return { label: m, key: `${yy}-${String(mm + 1).padStart(2, '0')}`, future: new Date(yy, mm, 1) > t }; });
  }

  function trendHTML(list) {
    const months = season();
    const values = months.map(m => m.future ? null : list.filter(i => i.date.startsWith(m.key)).length);
    const total = values.reduce((a, v) => a + (v || 0), 0);
    return `<p class="muted small">Nuovi infortuni per mese, stagione ${months[0].key.slice(0, 4)}/${months[9].key.slice(2, 4)}: ${total} in tutto.</p>
      ${GC.chart.monthLine(months.map(m => m.label), values, { unit: 'infortuni', unitOne: 'infortunio', name: 'Nuovi infortuni per mese' })}
      <details class="table-view"><summary>Mostra i dati in tabella</summary><table class="table compact"><tbody>
        ${months.map((m, k) => `<tr><td>${m.label}</td><td class="num">${values[k] ?? '–'}</td></tr>`).join('')}</tbody></table></details>`;
  }

  function recentHTML(list) {
    const recent = [...list].sort(byDate).slice(0, 6);
    if (!recent.length) return '<p class="muted">Nessun infortunio registrato. 🎉</p>';
    return `<div class="recent-grid">${recent.map(i => `<a class="recent-card${S.isActiveInjury(i) ? ' is-active' : ''}" href="#/injuries/player/${i.playerId}">
      ${U.avatar(S.player(i.playerId), 'sm')}
      <span class="rc-main"><strong>${esc(S.playerName(i.playerId))}</strong><span>${esc(title(i))}</span>
      <span class="muted small">Dal ${U.fmtDate(i.date)}${S.isActiveInjury(i) ? `, ${daysOut(i)} gg` : ` al ${U.fmtDate(i.returnDate)}`}</span></span>
    </a>`).join('')}</div>`;
  }

  function dashboard(view) {
    const ps = teamPlayers(), list = teamInjuries();
    const injured = ps.filter(p => S.activeInjury(p.id)).length, avail = ps.length - injured;
    const W = [['📋 Infortuni recenti', recentHTML(list)], ['📈 Andamento nel tempo', trendHTML(list)]];
    view.innerHTML = `
      <section class="profile-card inj-summary">
        <div class="section-head"><h2>Resoconto squadra</h2><a class="btn btn-sm btn-ghost" href="#/injuries/all">${icon('list')}Tutti gli infortuni</a></div>
        ${ps.length ? `<div class="inj-summary-body">
          <dl class="avail-stats">
            <div class="is-ok"><dt>Giocatori disponibili</dt><dd><strong>${avail}</strong>/${ps.length}</dd></div>
            <div class="is-red"><dt>Giocatori infortunati</dt><dd><strong>${injured}</strong>/${ps.length}</dd></div>
          </dl>
          ${GC.chart.pie([['Disponibili', avail], ['Infortunati', injured]], { unit: 'giocatori', unitOne: 'giocatore', total: 'in rosa', colors: COLORS, keepOrder: true })}
        </div>` : '<p class="muted">Aggiungi i giocatori in Info rosa per vedere il resoconto.</p>'}
      </section>
      <section class="profile-card widget" aria-label="Infortuni recenti e andamento">
        <div class="widget-head">
          <div class="segmented" role="tablist">${W.map(([l], k) => `<button role="tab" aria-selected="${state.widget === k}" data-w="${k}">${l}</button>`).join('')}</div>
        </div>
        <div class="widget-track" data-track>${W.map(([l, body], k) => `<div class="widget-page" role="tabpanel" aria-label="${esc(l)}" data-page="${k}">${body}</div>`).join('')}</div>
        <div class="widget-dots" aria-hidden="true">${W.map((_, k) => `<span class="${state.widget === k ? 'on' : ''}"></span>`).join('')}</div>
      </section>
      <section class="group">
        <h2 class="group-title"><span aria-hidden="true">👥</span> Rosa giocatori <span class="count">${ps.length}</span></h2>
        <div class="card-grid layout-grid">${S.orderPlayers(ps).map(p => {
          const n = S.data.injuries.filter(i => i.playerId === p.id).length, act = S.activeInjury(p.id);
          return `<a class="player-card${act ? ' is-injured' : ''}" href="#/injuries/player/${p.id}">${U.avatar(p, 'lg')}
            <span class="pc-main"><span class="pc-name">${esc(p.firstName)} <span class="pc-last">${esc(p.lastName)}</span></span>
            <span class="pc-meta">${n ? `${n} ${n === 1 ? 'infortunio' : 'infortuni'}` : 'Nessun infortunio'}</span></span>
            ${act ? '<span class="badge badge-red">🩹 Infortunato</span>' : ''}</a>`;
        }).join('')}</div>
      </section>`;
    // Il riquadro scorre di lato come un widget: con il dito oppure con i due pulsanti.
    const track = view.querySelector('[data-track]'), dots = [...view.querySelectorAll('.widget-dots span')], tabs = [...view.querySelectorAll('[data-w]')];
    // Il riquadro prende l'altezza della pagina visibile, non della più alta.
    const fit = k => { track.style.height = track.children[k].offsetHeight + 'px'; };
    const mark = k => { state.widget = k; fit(k); dots.forEach((d, j) => d.classList.toggle('on', j === k)); tabs.forEach((t, j) => t.setAttribute('aria-selected', j === k)); };
    requestAnimationFrame(() => { track.scrollLeft = state.widget * track.clientWidth; fit(state.widget); });
    track.addEventListener('scroll', () => { const k = Math.round(track.scrollLeft / track.clientWidth); if (k !== state.widget) mark(k); }, { passive: true });
    tabs.forEach(t => t.addEventListener('click', () => { mark(+t.dataset.w); track.scrollTo({ left: +t.dataset.w * track.clientWidth, behavior: 'smooth' }); }));
    GC.chart.bindTips(view);
  }

  /* ---------- Tutti gli infortuni ---------- */
  function row(i) {
    return `<li><a class="inj-row${S.isActiveInjury(i) ? ' is-active' : ''}" href="#/injuries/player/${i.playerId}">
      <div class="inj-days"><strong>${daysOut(i)}</strong><span>${daysOut(i) === 1 ? 'giorno' : 'giorni'}</span></div>
      <div class="inj-main">
        <span class="inj-name">${esc(S.playerName(i.playerId))}</span>
        <span class="inj-what">${esc(title(i))}</span>
        <span class="inj-meta">${U.fmtDate(i.date)} – ${S.isActiveInjury(i) ? 'in corso' : U.fmtDate(i.returnDate)}</span>
      </div>
      <div class="inj-side">${statusBadge(i)}</div>
    </a></li>`;
  }
  function allListHTML() {
    const q = state.q.trim().toLowerCase();
    const list = teamInjuries().filter(i => {
      const active = S.isActiveInjury(i);
      if (state.status === 'active' && !active) return false;
      if (state.status === 'closed' && active) return false;
      if (state.type !== 'all' && i.type !== state.type) return false;
      return !q || `${S.playerName(i.playerId)} ${i.title || ''} ${i.type || ''} ${i.bodyPart || ''}`.toLowerCase().includes(q);
    }).sort(byDate);
    if (!teamInjuries().length) return U.empty('Nessun infortunio registrato', 'Apri la pagina di un giocatore dal resoconto per registrare un infortunio.');
    if (!list.length) return U.empty('Nessun risultato', 'Nessun infortunio corrisponde alla ricerca.');
    return `<ul class="inj-list">${list.map(row).join('')}</ul>`;
  }
  function allView(view) {
    const types = S.data.fields.injuries.find(f => f.key === 'type')?.options || [];
    view.innerHTML = `
      <div class="toolbar">
        <label class="search">${icon('search')}<input type="search" placeholder="Cerca giocatore o infortunio" value="${esc(state.q)}" aria-label="Cerca"></label>
        <select data-f="status" aria-label="Stato">${U.options([['all', 'Tutti'], ['active', 'In corso'], ['closed', 'Terminati']], state.status, null)}</select>
        <select data-f="type" aria-label="Tipo">${U.options([['all', 'Tutti i tipi'], ...types.map(t => [t, t])], state.type, null)}</select>
      </div>
      <div data-list>${allListHTML()}</div>`;
    const list = view.querySelector('[data-list]');
    view.querySelector('input[type=search]').addEventListener('input', e => { state.q = e.target.value; list.innerHTML = allListHTML(); });
    view.querySelectorAll('[data-f]').forEach(s => s.addEventListener('change', () => { state[s.dataset.f] = s.value; list.innerHTML = allListHTML(); }));
  }

  /* ---------- Infortuni del giocatore ---------- */
  const fmtSize = n => n > 1e6 ? `${U.fmtNum(n / 1e6, 1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`;
  function injuryCard(i, n) {
    const active = S.isActiveInjury(i), files = i.attachments || [];
    return `<article class="profile-card inj-card${active ? ' is-active' : ''}" data-inj="${i.id}">
      <header class="inj-card-head">
        <span class="inj-num" aria-hidden="true">${n}</span>
        <div><h3>${esc(title(i))}</h3><p class="muted small">${U.fmtDate(i.date)}${details(i) ? `, ${esc(details(i))}` : ''}</p></div>
        <a class="btn btn-sm btn-ghost" href="#/injuries/edit/${i.id}" aria-label="Modifica infortunio ${n}">${icon('edit')}<span class="hide-xs">Modifica</span></a>
      </header>
      <div class="inj-desc"><h4>Descrizione</h4>${i.notes ? `<p>${esc(i.notes).replace(/\n/g, '<br>')}</p>` : '<p class="muted">Nessuna descrizione.</p>'}</div>
      <div class="inj-files"><h4>📎 Allegati</h4>
        ${files.length ? `<ul class="file-list">${files.map((f, k) => `<li>
          <button class="file-open" data-open="${k}">${icon('file')}<span><strong>${esc(f.name)}</strong><small>${fmtSize(f.size)}</small></span></button>
          <button class="icon-btn danger" data-unfile="${k}" aria-label="Elimina ${esc(f.name)}">${icon('trash')}</button></li>`).join('')}</ul>` : '<p class="muted small">Nessun allegato.</p>'}
        <label class="btn btn-sm btn-ghost">${icon('paperclip')}<span data-upload-label>Aggiungi allegato</span><input type="file" accept="application/pdf,image/*" data-upload hidden></label>
        <small class="hint">PDF o foto, fino a 10 MB. Serve la connessione.</small>
      </div>
      <div class="inj-end">
        <label class="check-row"><input type="checkbox" data-end${active ? '' : ' checked'}> <span>Segna come terminato</span></label>
        <label class="inline-field"><span>il</span><input type="date" data-end-date value="${esc(i.returnDate || U.today())}" min="${esc(i.date)}" aria-label="Data di fine infortunio"></label>
        ${statusBadge(i)}
      </div>
    </article>`;
  }

  function playerView(view, pid) {
    const p = S.player(pid);
    if (!p) { view.innerHTML = U.empty('Giocatore non trovato', 'Potrebbe essere stato eliminato.', '<a class="btn btn-primary" href="#/injuries">Torna agli infortuni</a>'); return; }
    // Numerati dal primo al più recente; mostrati dal più recente.
    const list = S.data.injuries.filter(i => i.playerId === p.id).sort((a, b) => a.date.localeCompare(b.date));
    const foot = S.data.fields.players.find(f => f.key === 'foot');
    view.innerHTML = `
      <section class="profile-hero${S.activeInjury(p.id) ? ' is-injured' : ''}">
        ${U.avatar(p, 'xl')}
        <div class="ph-main">
          <h2>${esc(p.lastName)} <span class="pc-first">${esc(p.firstName)}</span></h2>
          <p class="muted">${[p.birthDate && `Nato il ${U.fmtDate(p.birthDate)}`, foot?.enabled && p.foot && `Piede ${esc(p.foot.toLowerCase())}`].filter(Boolean).join(', ') || '&nbsp;'}</p>
          <a class="link small" href="#/player/${p.id}">Apri la scheda del giocatore</a>
        </div>
      </section>
      <div class="section-head"><h2>Infortuni <span class="count">${list.length}</span></h2><a class="btn btn-primary" href="#/injuries/new/${p.id}">${icon('plus')}Nuovo infortunio</a></div>
      ${list.length ? `<div class="inj-cards">${list.map((i, k) => [i, k + 1]).reverse().map(([i, n]) => injuryCard(i, n)).join('')}</div>`
        : U.empty('Nessun infortunio', `${esc(p.firstName)} non ha infortuni registrati.`)}`;

    const injOf = el => S.data.injuries.find(x => x.id === el.closest('[data-inj]').dataset.inj);
    view.addEventListener('change', async e => {
      const t = e.target;
      if (t.matches('[data-end]')) {
        const i = injOf(t), date = t.closest('.inj-end').querySelector('[data-end-date]').value || U.today();
        if (t.checked && date < i.date) { t.checked = false; return U.toast('La fine non può precedere l\'inizio dell\'infortunio'); }
        S.upsert('injuries', { ...i, returnDate: t.checked ? date : '' });
        return U.toast(t.checked ? `Infortunio terminato il ${U.fmtDate(date)}` : 'Infortunio di nuovo in corso');
      }
      if (t.matches('[data-end-date]')) {
        const i = injOf(t); if (S.isActiveInjury(i) || !t.value) return;
        if (t.value < i.date) { t.value = i.returnDate; return U.toast('La fine non può precedere l\'inizio dell\'infortunio'); }
        S.upsert('injuries', { ...i, returnDate: t.value }); return U.toast('Data di fine aggiornata');
      }
      if (t.matches('[data-upload]') && t.files[0]) {
        const i = injOf(t), lbl = t.closest('label');
        lbl.classList.add('is-busy'); lbl.querySelector('[data-upload-label]').textContent = 'Caricamento…';
        try {
          const f = await GC.files.upload(i.id, t.files[0]);
          const cur = S.data.injuries.find(x => x.id === i.id);
          S.upsert('injuries', { ...cur, attachments: [...(cur.attachments || []), f] });
          U.toast('Allegato caricato');
        } catch (err) { U.toast(err.message); GC.refresh(); }
      }
    });
    view.addEventListener('click', async e => {
      const o = e.target.closest('[data-open]');
      if (o) { try { await GC.files.open(injOf(o).attachments[+o.dataset.open].path); } catch (err) { U.toast(err.message); } return; }
      const d = e.target.closest('[data-unfile]');
      if (d) {
        const i = injOf(d), f = i.attachments[+d.dataset.unfile];
        if (!await U.confirm(`Eliminare l'allegato "${f.name}"? Il file verrà cancellato.`)) return;
        try { await GC.files.remove([f.path]); } catch (err) { return U.toast(err.message); }
        S.upsert('injuries', { ...i, attachments: i.attachments.filter(x => x !== f) }); U.toast('Allegato eliminato');
      }
    });
  }

  /* ---------- Modulo nella pagina ---------- */
  function formView(view, inj, isNew) {
    const fields = S.fields('injuries');
    const back = inj.playerId ? `#/injuries/player/${inj.playerId}` : '#/injuries';
    view.innerHTML = `<form id="injury-form" class="profile-card edit-form" novalidate>
        <div class="section-head"><h2>${isNew ? 'Nuovo infortunio' : esc(title(inj))}</h2></div>
        ${U.formHTML(fields, inj)}
        <p class="form-error" role="alert" hidden></p>
        <div class="edit-bar">
          ${isNew ? '' : `<button type="button" class="btn btn-danger-ghost" data-delete>${icon('trash')}<span class="hide-sm">Elimina infortunio</span></button>`}
          <span class="grow"></span>
          <a class="btn btn-ghost" href="${back}" data-discard>Annulla</a>
          <button type="submit" class="btn btn-primary">${icon('check')}${isNew ? 'Registra<span class="hide-sm"> infortunio</span>' : 'Salva<span class="hide-sm"> modifiche</span>'}</button>
        </div>
      </form>`;
    const form = view.querySelector('form'), err = form.querySelector('.form-error');
    form.addEventListener('submit', e => {
      e.preventDefault();
      const o = U.readForm(form, fields);
      const msg = U.validate(o, fields)
        || (o.returnDate && o.returnDate < o.date ? 'La fine dell\'infortunio non può precedere la data di inizio.' : '');
      if (msg) { err.textContent = msg; err.hidden = false; err.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
      const saved = S.upsert('injuries', { ...inj, ...o });
      U.toast(isNew ? 'Infortunio registrato' : 'Modifiche salvate');
      GC.go(`#/injuries/player/${saved.playerId}`);
    });
    form.querySelector('[data-delete]')?.addEventListener('click', async () => {
      const files = inj.attachments || [];
      if (!await U.confirm(`Eliminare questo infortunio?${files.length ? ` Verranno cancellati anche ${files.length} allegati.` : ''}`)) return;
      if (files.length) { try { await GC.files.remove(files.map(f => f.path)); } catch (e) { return U.toast(e.message); } }
      GC.drafts?.clearHash(); GC.go(back); S.remove('injuries', inj.id); U.toast('Infortunio eliminato');
    });
  }

  GC.pages.injuries = {
    nav: 'injuries',
    back: ([sub, id] = []) => {
      if (!sub) return '#/team';
      if (sub === 'new') return `#/injuries/player/${id}`;
      if (sub === 'edit') { const i = S.data.injuries.find(x => x.id === id); return i ? `#/injuries/player/${i.playerId}` : '#/injuries'; }
      return '#/injuries';
    },
    title: ([sub, id] = []) => ({ all: 'Tutti gli infortuni', player: S.player(id) ? S.playerName(id) : 'Infortuni', new: 'Nuovo infortunio', edit: 'Modifica infortunio' }[sub] || 'Gestione infortuni'),
    actions: ([sub] = []) => sub === 'new' || sub === 'edit' ? `<button type="submit" form="injury-form" class="btn btn-primary">${icon('check')}<span class="hide-xs">Salva</span></button>` : '',
    render(view, [sub, id] = []) {
      if (sub === 'all') return allView(view);
      if (sub === 'player') return playerView(view, id);
      if (sub === 'new') return formView(view, { date: U.today(), playerId: id }, true);
      if (sub === 'edit') {
        const i = S.data.injuries.find(x => x.id === id);
        if (!i) { view.innerHTML = U.empty('Infortunio non trovato', 'Potrebbe essere stato eliminato.', '<a class="btn btn-primary" href="#/injuries">Torna agli infortuni</a>'); return; }
        return formView(view, i, false);
      }
      return dashboard(view);
    }
  };
})();
