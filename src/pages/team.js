/* Home della squadra: nome, foto e i quattro riquadri (rosa, infortuni, dati, RPE-TQR). */
(function () {
  const GC = window.GC, S = GC.store, U = GC.ui, { esc, icon } = U;

  function lastDate(list) { return list.map(x => x.date).sort().pop(); }

  GC.pages.team = {
    nav: 'team',
    title: () => S.team(GC.teamId)?.name || 'Squadra',
    back: '#/home',
    actions: `<a class="btn btn-ghost" href="#/settings" aria-label="Impostazioni">${icon('settings')}<span class="hide-xs">Impostazioni</span></a>`,
    render(view) {
      const t = S.team(GC.teamId);
      const ps = S.sortedPlayers(t.id), ids = new Set(ps.map(p => p.id));
      const injured = ps.filter(p => S.activeInjury(p.id)).length;
      const lastTest = lastDate([...S.data.evaluations, ...S.data.ratings].filter(e => ids.has(e.playerId)));
      const sessions = S.data.sessions.filter(s => s.teamId === t.id);
      const lastSession = lastDate(sessions);
      const club = S.data.club || {};
      const tile = (href, emoji, title, sub, cls = '') => `<a class="team-tile${cls}" href="${href}">
        <span class="tt-emoji" aria-hidden="true">${emoji}</span>
        <span class="tt-title">${title}</span>
        <span class="tt-sub">${sub}</span>
      </a>`;
      view.innerHTML = `
        <section class="team-hero${t.photo ? ' has-photo' : ''}">
          ${t.photo ? `<img class="team-photo" src="${esc(t.photo)}" alt="Foto della squadra ${esc(t.name)}">`
            : `<button class="team-photo-empty" data-edit-team>${icon('camera')}<span>Aggiungi la foto della squadra</span></button>`}
          <div class="team-hero-text">
            ${club.logo ? `<img class="club-logo-sm" src="${esc(club.logo)}" alt="">` : ''}
            <div>
              <h2>${esc(t.name)}</h2>
              <p>${esc([club.name, t.category, t.season].filter(Boolean).join(', ') || 'Nessun dettaglio')}</p>
            </div>
            <button class="btn btn-sm btn-ghost team-edit" data-edit-team>${icon('edit')}<span class="hide-xs">Modifica</span></button>
          </div>
        </section>
        <nav class="team-tiles" aria-label="Sezioni della squadra">
          ${tile('#/players', '👥', 'Info rosa', `${ps.length} ${ps.length === 1 ? 'giocatore' : 'giocatori'}`)}
          ${tile('#/injuries', '🩹', 'Gestione infortuni', injured ? `${injured} ${injured === 1 ? 'infortunato' : 'infortunati'}` : 'Tutti disponibili', injured ? ' has-alert' : '')}
          ${tile('#/evaluations', '📊', 'Dati giocatori', lastTest ? `Ultima valutazione ${U.fmtDate(lastTest)}` : 'Test, schede e report')}
          ${tile('#/wellness', '💪', 'RPE-TQR', lastSession ? `Ultima seduta ${U.fmtDate(lastSession)}` : 'Fatica e recupero')}
        </nav>`;
      view.querySelectorAll('[data-edit-team]').forEach(b => b.addEventListener('click', () => GC.pages.settings.openTeam(t)));
    }
  };
})();
