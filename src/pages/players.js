/* Info rosa: griglia o elenco, ricerca per nome/cognome/ruolo, ordine per reparto (predefinito), alfabetico o per numero. */
(function () {
  const GC = window.GC, S = GC.store, U = GC.ui, { esc, icon } = U;
  const PREF = 'monolith.rosa';
  const saved = (() => { try { return JSON.parse(localStorage.getItem(PREF) || '{}'); } catch { return {}; } })();
  const state = { role: 'all', q: '', sort: saved.sort || 'role', layout: saved.layout || 'grid' };
  const remember = () => localStorage.setItem(PREF, JSON.stringify({ sort: state.sort, layout: state.layout }));

  // Creazione e modifica avvengono nella pagina del giocatore (#/player/new, #/player/<id>/edit).
  function openPlayer(p) {
    if (p) return GC.go(`#/player/${p.id}/edit`);
    GC.pages.player.newTeam = GC.teamId;
    GC.go('#/player/new');
  }

  const repartoOf = p => S.roleGroup(p.roles?.[0]);

  function card(p) {
    const inj = S.activeInjury(p.id);
    const roles = p.roles || [];
    const g = repartoOf(p);
    const roleHTML = roles.length
      ? `<span class="pc-roles"><span class="role-main rep-${g}">${esc(roles[0])}</span>${roles.slice(1).map(r => `<span class="role">${esc(r)}</span>`).join('')}</span>`
      : '<span class="pc-meta">Nessun ruolo assegnato</span>';
    return `<a class="player-card${inj ? ' is-injured' : ''}" href="#/player/${p.id}" data-id="${p.id}">
      ${U.avatar(p, state.layout === 'grid' ? 'lg' : '')}
      <span class="pc-main">
        <span class="pc-name">${esc(p.firstName)} <span class="pc-last">${esc(p.lastName)}</span></span>
        ${roleHTML}
      </span>
      ${inj ? `<span class="badge badge-red">🩹 Infortunato</span>` : ''}
    </a>`;
  }

  function listHTML() {
    const all = S.sortedPlayers(GC.teamId);
    if (!all.length) return U.empty('Nessun giocatore in rosa',
      'Aggiungi il primo giocatore, oppure carica i dati di esempio per provare l\'app.',
      `<div class="row-gap"><button class="btn btn-primary" data-new>${icon('plus')}Nuovo giocatore</button><button class="btn btn-ghost" data-demo>Carica dati di esempio</button></div>`);
    const q = state.q.trim().toLowerCase();
    const ps = S.orderPlayers(all.filter(p =>
      (state.role === 'all' || (p.roles || []).includes(state.role)) &&
      (!q || `${p.firstName} ${p.lastName} ${p.number ?? ''} ${(p.roles || []).join(' ')}`.toLowerCase().includes(q))), state.sort);
    if (!ps.length) return U.empty('Nessun risultato', 'Nessun giocatore corrisponde alla ricerca.');
    const grid = l => `<div class="card-grid layout-${state.layout}">${l.map(card).join('')}</div>`;
    if (state.sort !== 'role') return `<section class="group"><h2 class="group-title">Rosa <span class="count">${ps.length}</span></h2>${grid(ps)}</section>`;
    return U.REPARTI.map(([emoji, name], g) => {
      const l = ps.filter(p => repartoOf(p) === g); if (!l.length) return '';
      return `<section class="group"><h2 class="group-title"><span aria-hidden="true">${emoji}</span> ${name} <span class="count">${l.length}</span></h2>${grid(l)}</section>`;
    }).join('');
  }

  GC.pages.players = {
    title: 'Info rosa',
    back: '#/team',
    actions: `<button class="btn btn-primary" data-new>${icon('plus')}<span class="hide-xs">Nuovo giocatore</span></button>`,
    render(view) {
      view.innerHTML = `
        <div class="toolbar rosa-toolbar">
          <label class="search">${icon('search')}<input type="search" placeholder="Cerca nome, cognome o ruolo" value="${esc(state.q)}" aria-label="Cerca giocatore"></label>
          <select data-f="role" aria-label="Filtra per ruolo">${U.options([['all', 'Tutti i ruoli'], ...S.data.roles.map(r => [r, r])], state.role, null)}</select>
          <label class="inline-field"><span>Ordina</span><select data-f="sort">${U.options([['role', 'Per reparto'], ['name', 'Alfabetico'], ['number', 'Numero di maglia']], state.sort, null)}</select></label>
          <div class="view-toggle" role="group" aria-label="Disposizione">
            <button class="icon-btn" data-layout="grid" aria-pressed="${state.layout === 'grid'}" aria-label="Griglia" title="Griglia">${icon('grid')}</button>
            <button class="icon-btn" data-layout="list" aria-pressed="${state.layout === 'list'}" aria-label="Elenco" title="Elenco">${icon('list')}</button>
          </div>
        </div>
        <div data-list>${listHTML()}</div>`;
      const list = view.querySelector('[data-list]');
      view.querySelector('input[type=search]').addEventListener('input', e => { state.q = e.target.value; list.innerHTML = listHTML(); });
      view.querySelectorAll('[data-f]').forEach(s => s.addEventListener('change', () => { state[s.dataset.f] = s.value; remember(); list.innerHTML = listHTML(); }));
      view.querySelectorAll('[data-layout]').forEach(b => b.addEventListener('click', () => { state.layout = b.dataset.layout; remember(); GC.refresh(); }));
      view.addEventListener('click', e => {
        if (e.target.closest('[data-new]')) return openPlayer();
        if (e.target.closest('[data-demo]')) { S.loadDemo(); U.toast('Dati di esempio caricati'); }
      });
    },
    onAction(e) { if (e.target.closest('[data-new]')) openPlayer(); },
    openPlayer
  };
})();
