/* Navigazione e ciclo di render. Rotte: #/pagina oppure #/pagina/parametro (es. #/player/<id>). */
(function () {
  const GC = window.GC, U = GC.ui;
  // [rotta, etichetta, icona, chiave di navigazione]. Impostazioni non compare nella barra in basso su mobile.
  const ROUTES = [
    ['team', 'Squadra', 'home', 'team'],
    ['players', 'Rosa', 'players', 'players'],
    ['injuries', 'Infortuni', 'injuries', 'injuries'],
    ['evaluations', 'Dati', 'report', 'data'],
    ['wellness', 'RPE-TQR', 'evaluations', 'wellness'],
    ['settings', 'Impostazioni', 'settings', 'settings']
  ];
  const navList = document.getElementById('nav-list');
  const view = document.getElementById('view');
  const title = document.getElementById('page-title');
  const actions = document.getElementById('page-actions');
  const topbar = document.querySelector('.topbar');

  navList.innerHTML = ROUTES.map(([k, l, ic, nav]) =>
    `<li${k === 'settings' ? ' class="nav-secondary"' : ''}><a href="#/${k}" data-route="${nav}">${U.icon(ic)}<span>${l}</span></a></li>`).join('');

  const parse = () => {
    const [r, ...params] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
    return GC.pages[r] ? { r, params } : { r: 'home', params: [] };
  };
  const val = v => typeof v === 'function' ? v(GC.params) : v;
  const teamSwitch = document.getElementById('team-switch');
  let lastKey = null;

  function render() {
    let { r, params } = parse(), page = GC.pages[r];
    // Senza accesso non si mostra nulla dei dati: solo la pagina di login.
    const signedIn = GC.auth?.state === 'in';
    // Il modulo RPE-TQR del giocatore (#/r/<token>) è pubblico: non richiede l'accesso.
    const isPublic = !!page?.public;
    document.body.classList.toggle('is-auth', !signedIn || isPublic);
    if (!signedIn && !isPublic) { r = 'login'; params = []; page = GC.pages.login; }
    else if (r === 'login') { history.replaceState(null, '', '#/home'); return render(); }
    // Ogni sezione lavora su una squadra: senza squadra scelta si torna alla homepage.
    if (!isPublic && !page.noTeam && r !== 'settings' && !GC.store.team(GC.teamId)) {
      history.replaceState(null, '', '#/home');
      return render();
    }
    GC.params = params;
    U.applyClub();
    document.body.classList.toggle('is-home', r === 'home');
    const team = GC.store.team(GC.teamId);
    teamSwitch.hidden = !team || r === 'home';
    teamSwitch.innerHTML = team ? `${U.esc(team.name)}${U.icon('swap')}` : '';
    const key = location.hash;
    const y = key === lastKey ? window.scrollY : 0;
    const navKey = page.nav || r;
    navList.querySelectorAll('a').forEach(a => {
      if (a.dataset.route === navKey) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    const t = val(page.title);
    title.textContent = t;
    document.title = `${t} · Monolith`;
    topbar.querySelector('.back-btn')?.remove();
    const back = val(page.back);
    if (back) topbar.insertAdjacentHTML('afterbegin',
      `<a class="icon-btn back-btn" href="${back}" aria-label="Indietro">${U.icon('back')}</a>`);
    actions.innerHTML = val(page.actions) || '';
    const host = document.createElement('div');
    host.className = `page page-${r}`;
    view.replaceChildren(host);
    page.render(host, params);
    GC.drafts?.restore(host);
    window.scrollTo(0, y);
    if (key !== lastKey) view.focus({ preventScroll: true });
    lastKey = key;
  }

  actions.addEventListener('click', e => GC.pages[parse().r].onAction?.(e, GC.params));
  window.addEventListener('hashchange', render);
  document.addEventListener('gc:change', render);
  GC.refresh = render;
  GC.go = hash => { location.hash = hash; };
  render();
})();
