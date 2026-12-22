(function () {
  const GC = window.GC, S = GC.store, U = GC.ui, { esc, icon } = U;
  const state = { team: 'all', role: 'all', q: '' };

  // Creazione e modifica avvengono nella pagina del giocatore (#/player/new, #/player/<id>/edit).
  function openPlayer(p) {
    if (p) return GC.go(`#/player/${p.id}/edit`);
    GC.pages.player.newTeam = GC.teamId;
    GC.go('#/player/new');
  }

  function card(p) {
    const inj = S.activeInjury(p.id);
    const roles = (p.roles || []);
    const extra = S.fields('players').filter(f => !['photo', 'firstName', 'lastName', 'teamId', 'number', 'roles', 'notes'].includes(f.key) && p[f.key] != null && p[f.key] !== '');
    const meta = extra.slice(0, 2).map(f => f.type === 'date' ? U.fmtDate(p[f.key]) : esc(p[f.key])).join(', ');
    return `<a class="player-card${inj ? ' is-injured' : ''}" href="#/player/${p.id}" data-id="${p.id}">
      ${U.avatar(p)}
      <span class="pc-main">
        <span class="pc-name">${esc(p.lastName)} <span class="pc-first">${esc(p.firstName)}</span></span>
        ${roles.length ? `<span class="pc-roles"><span class="role-main">${esc(roles[0])}</span>${roles.slice(1).map(r => `<span class="role">${esc(r)}</span>`).join('')}</span>` : '<span class="pc-meta">Nessun ruolo assegnato</span>'}
        ${meta ? `<span class="pc-meta">${meta}</span>` : ''}
      </span>
      ${inj ? `<span class="badge badge-red">Infortunato</span>` : ''}
    </a>`;
  }

  function listHTML() {
    const q = state.q.toLowerCase();
    const ps = S.sortedPlayers(GC.teamId).filter(p =>
      (state.role === 'all' || (p.roles || []).includes(state.role)) &&
      (!q || `${p.firstName} ${p.lastName} ${p.number ?? ''}`.toLowerCase().includes(q)));
    if (!S.sortedPlayers(GC.teamId).length) return U.empty('Nessun giocatore in rosa',
      'Aggiungi il primo giocatore, oppure carica i dati di esempio per provare l\'app.',
      `<div class="row-gap"><button class="btn btn-primary" data-new>${icon('plus')}Nuovo giocatore</button><button class="btn btn-ghost" data-demo>Carica dati di esempio</button></div>`);
    if (!ps.length) return U.empty('Nessun risultato', 'Nessun giocatore corrisponde ai filtri.');
    const groups = S.data.teams.map(t => [t, ps.filter(p => p.teamId === t.id)]).filter(([, l]) => l.length);
    return groups.map(([_t, l]) => `<section class="group"><h2 class="group-title">Rosa <span class="count">${l.length}</span></h2>
      <div class="card-grid">${l.map(card).join('')}</div></section>`).join('');
  }

  GC.pages.players = {
    title: 'Giocatori',
    actions: `<button class="btn btn-primary" data-new>${icon('plus')}<span class="hide-xs">Nuovo giocatore</span></button>`,
    render(view) {
      view.innerHTML = `
        <div class="toolbar">
          <label class="search">${icon('search')}<input type="search" placeholder="Cerca per nome o numero" value="${esc(state.q)}" aria-label="Cerca giocatore"></label>
          <select data-f="role" aria-label="Ruolo">${U.options([['all', 'Tutti i ruoli'], ...S.data.roles.map(r => [r, r])], state.role, null)}</select>
        </div>
        <div data-list>${listHTML()}</div>`;
      const list = view.querySelector('[data-list]');
      view.querySelector('input[type=search]').addEventListener('input', e => { state.q = e.target.value; list.innerHTML = listHTML(); });
      view.querySelectorAll('[data-f]').forEach(s => s.addEventListener('change', () => { state[s.dataset.f] = s.value; list.innerHTML = listHTML(); }));
      view.addEventListener('click', e => {
        const c = e.target.closest('.player-card'); if (c) return GC.go('#/player/' + c.dataset.id);
        if (e.target.closest('[data-new]')) return openPlayer();
        if (e.target.closest('[data-demo]')) { S.loadDemo(); U.toast('Dati di esempio caricati'); }
      });
    },
    onAction(e) { if (e.target.closest('[data-new]')) openPlayer(); },
    openPlayer
  };
})();
