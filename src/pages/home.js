/* Homepage: logo e colore della società, scelta della squadra. Le impostazioni valgono per tutte le squadre. */
(function () {
  const GC = window.GC, S = GC.store, U = GC.ui, { esc, icon } = U;
  const LAST = 'goalcoach.lastTeam';

  GC.selectTeam = id => {
    GC.teamId = id;
    localStorage.setItem(LAST, id);
    GC.go('#/team');
  };

  function teamCard(t, last) {
    const ps = S.sortedPlayers(t.id);
    const injured = ps.filter(p => S.activeInjury(p.id)).length;
    return `<button class="team-card${t.id === last ? ' is-last' : ''}" data-team="${t.id}">
      ${t.photo ? `<img class="tc-photo" src="${esc(t.photo)}" alt="">` : '<span class="tc-photo tc-photo-empty" aria-hidden="true">⚽</span>'}
      <span class="tc-body">
        <span class="tc-top">
          <span class="team-name">${esc(t.name)}</span>
          ${t.id === last ? '<span class="badge badge-ok">Ultima aperta</span>' : ''}
        </span>
        <span class="team-meta">${esc([t.category, t.season].filter(Boolean).join(', ') || 'Nessun dettaglio')}</span>
        <span class="team-stats">
          <span><strong>${ps.length}</strong> ${ps.length === 1 ? 'giocatore' : 'giocatori'}</span>
          <span class="${injured ? 'is-red' : ''}"><strong>${injured}</strong> ${injured === 1 ? 'infortunato' : 'infortunati'}</span>
        </span>
      </span>
    </button>`;
  }

  GC.pages.home = {
    noTeam: true,
    title: 'Scegli la squadra',
    render(view) {
      const last = localStorage.getItem(LAST);
      const club = S.data.club || {};
      const hasClub = !!(club.logo || club.name);
      view.innerHTML = `
        <header class="home-head">
          <div class="brand home-brand"><span class="brand-mark" aria-hidden="true"></span><span>Monolith</span></div>
          <a class="btn btn-ghost" href="#/settings">${icon('settings')}<span class="hide-xs">Impostazioni</span></a>
        </header>
        <section class="club-banner${hasClub ? '' : ' is-empty'}">
          ${club.logo ? `<img class="club-logo" src="${esc(club.logo)}" alt="Logo ${esc(club.name || 'della società')}">` : ''}
          <div class="club-text">
            ${club.name ? `<p class="club-name">${esc(club.name)}</p>` : ''}
            <h1 class="home-title">Con quale squadra lavori oggi?</h1>
            ${hasClub ? '' : `<a class="btn btn-sm btn-ghost" href="#/settings/club">${icon('camera')}Aggiungi logo e colore della società</a>`}
          </div>
        </section>
        <div class="team-grid">
          ${S.data.teams.map(t => teamCard(t, last)).join('')}
          <button class="team-card team-add" data-add>${icon('plus')}<span>Nuova squadra</span></button>
        </div>
        <p class="muted home-note">Test, ruoli, campi e anamnesi configurati in Impostazioni valgono per tutte le squadre.</p>`;
      view.addEventListener('click', e => {
        const b = e.target.closest('[data-team]'); if (b) return GC.selectTeam(b.dataset.team);
        if (e.target.closest('[data-add]')) GC.pages.settings.openTeam();
      });
    }
  };
})();
