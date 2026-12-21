/* Homepage: scelta della squadra su cui lavorare. Le impostazioni restano comuni a tutte le squadre. */
(function () {
  const GC = window.GC, S = GC.store, U = GC.ui, { esc, icon } = U;
  const LAST = 'goalcoach.lastTeam';

  GC.selectTeam = id => {
    GC.teamId = id;
    localStorage.setItem(LAST, id);
    GC.go('#/players');
  };

  function teamCard(t, last) {
    const ps = S.sortedPlayers(t.id);
    const injured = ps.filter(p => S.activeInjury(p.id)).length;
    const ids = new Set(ps.map(p => p.id));
    const lastEval = S.data.evaluations.filter(e => ids.has(e.playerId)).map(e => e.date).sort().pop();
    return `<button class="team-card${t.id === last ? ' is-last' : ''}" data-team="${t.id}">
      <span class="tc-top">
        <span class="team-name">${esc(t.name)}</span>
        ${t.id === last ? '<span class="badge badge-ok">Ultima aperta</span>' : ''}
      </span>
      <span class="team-meta">${esc([t.category, t.season].filter(Boolean).join(', ') || 'Nessun dettaglio')}</span>
      <span class="team-stats">
        <span><strong>${ps.length}</strong> ${ps.length === 1 ? 'giocatore' : 'giocatori'}</span>
        <span class="${injured ? 'is-red' : ''}"><strong>${injured}</strong> ${injured === 1 ? 'infortunato' : 'infortunati'}</span>
        <span>${lastEval ? `Ultimo test il <strong>${U.fmtDate(lastEval)}</strong>` : 'Nessun test registrato'}</span>
      </span>
    </button>`;
  }

  GC.pages.home = {
    noTeam: true,
    title: 'Scegli la squadra',
    render(view) {
      const last = localStorage.getItem(LAST);
      view.innerHTML = `
        <header class="home-head">
          <div class="brand home-brand"><span class="brand-mark" aria-hidden="true"></span><span>GoalCoach</span></div>
          <a class="btn btn-ghost" href="#/settings">${icon('settings')}<span class="hide-xs">Impostazioni</span></a>
        </header>
        <h1 class="home-title">Con quale squadra lavori oggi?</h1>
        <div class="team-grid">
          ${S.data.teams.map(t => teamCard(t, last)).join('')}
          <button class="team-card team-add" data-add>${icon('plus')}<span>Nuova squadra</span></button>
        </div>
        <p class="muted home-note">Test, ruoli e campi configurati in Impostazioni valgono per tutte le squadre.</p>`;
      view.addEventListener('click', e => {
        const b = e.target.closest('[data-team]'); if (b) return GC.selectTeam(b.dataset.team);
        if (e.target.closest('[data-add]')) GC.pages.settings.openTeam();
      });
    }
  };
})();
