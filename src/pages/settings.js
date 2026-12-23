(function () {
  const GC = window.GC, S = GC.store, U = GC.ui, { esc, icon } = U;
  const state = { tab: 'club', page: 'players' };
  const PAGES = { players: 'Giocatori', injuries: 'Infortuni', evaluations: 'Valutazioni' };
  const TYPES = { text: 'Testo breve', textarea: 'Testo lungo', number: 'Numero', date: 'Data', select: 'Elenco a scelta', checkbox: 'Sì / No' };
  const SYS_TYPES = { team: 'Squadra', player: 'Giocatore', test: 'Test', roles: 'Ruoli', photo: 'Immagine' };
  const BETTER = { higher: 'Maggiore è meglio', lower: 'Minore è meglio', none: 'Nessun ordine (es. peso)' };


  /* ---------- Campi ---------- */
  function openField(page, field) {
    const isNew = !field;
    const f = field || { type: 'text', enabled: true };
    const sys = !!SYS_TYPES[f.type];
    const body = `<div class="form-grid">
      <div class="field"><label for="ff_label">Nome del campo <span class="req">*</span></label><input id="ff_label" name="label" value="${esc(f.label)}" autocomplete="off"></div>
      <div class="field"><label for="ff_type">Tipo</label>${sys || f.builtin
        ? `<input id="ff_type" value="${esc(TYPES[f.type] || SYS_TYPES[f.type])}" disabled>`
        : `<select id="ff_type" name="type">${U.options(Object.entries(TYPES), f.type, null)}</select>`}</div>
      <div class="field span-2" data-opts ${f.type === 'select' ? '' : 'hidden'}><label for="ff_opts">Opzioni, una per riga</label><textarea id="ff_opts" name="options" rows="4">${esc((f.options || []).join('\n'))}</textarea></div>
    </div>`;
    U.openSheet({
      title: isNew ? `Nuovo campo in ${PAGES[page]}` : `Campo: ${f.label}`,
      body,
      submitLabel: isNew ? 'Aggiungi campo' : 'Salva campo',
      onMount(form) {
        form.elements.type?.addEventListener('change', e => { form.querySelector('[data-opts]').hidden = e.target.value !== 'select'; });
      },
      onSubmit(form) {
        const label = form.elements.label.value.trim();
        if (!label) return 'Inserisci il nome del campo.';
        const type = form.elements.type ? form.elements.type.value : f.type;
        const opts = form.elements.options.value.split('\n').map(s => s.trim()).filter(Boolean);
        if (type === 'select' && !opts.length) return 'Inserisci almeno un\'opzione.';
        const upd = { ...f, label, type, options: type === 'select' ? opts : undefined };
        const list = S.data.fields[page];
        if (isNew) list.push({ ...upd, key: 'c_' + S.uid(), builtin: false });
        else list[list.indexOf(field)] = upd;
        S.save(); U.toast(isNew ? 'Campo aggiunto' : 'Campo salvato');
      },
      danger: isNew || f.builtin ? null : {
        label: 'Elimina campo', async onClick() {
          const ok = await U.confirm(`Eliminare il campo "${f.label}"? I valori già salvati non saranno più visibili.`);
          if (ok) { S.data.fields[page] = S.data.fields[page].filter(x => x !== field); S.save(); U.toast('Campo eliminato'); }
          return ok;
        }
      }
    });
  }

  function fieldsTab() {
    const list = S.data.fields[state.page];
    return `<p class="muted intro">Scegli quali informazioni salvare in ogni pagina. I campi con il lucchetto sono necessari al funzionamento e non si possono disattivare.</p>
      <div class="segmented sub" role="tablist" aria-label="Pagina">
        ${Object.entries(PAGES).map(([k, l]) => `<button role="tab" aria-selected="${state.page === k}" data-page="${k}">${l}</button>`).join('')}
      </div>
      <ul class="set-list" data-sort="fields">${list.map((f, i) => `<li>
        ${U.dragHandle(f.label)}
        <label class="switch" title="${f.locked ? 'Campo obbligatorio' : 'Mostra o nascondi'}">
          <input type="checkbox" data-toggle="${i}"${f.enabled ? ' checked' : ''}${f.locked ? ' disabled' : ''} aria-label="Attiva ${esc(f.label)}"><span></span></label>
        <button class="set-main" data-edit="${i}">
          <span class="set-title">${esc(f.label)}${f.locked ? ` <span class="lock" title="Campo obbligatorio">${icon('lock')}</span>` : ''}</span>
          <span class="set-sub">${esc(TYPES[f.type] || SYS_TYPES[f.type])}${f.builtin ? '' : ', personalizzato'}${f.type === 'select' ? `: ${esc((f.options || []).join(', '))}` : ''}</span>
        </button></li>`).join('')}
      </ul>
      <button class="btn btn-ghost" data-add-field>${icon('plus')}Aggiungi campo a ${PAGES[state.page]}</button>`;
  }

  /* ---------- Test: elenco ed editor nella pagina ---------- */
  function targetRow(r = {}) {
    const cats = [...new Set(S.data.teams.map(t => t.category).filter(Boolean))];
    return `<li class="target-row">
      <label><span>Ruolo</span><select name="t_role">${U.options([['', 'Tutti i ruoli'], ...S.data.roles.map(x => [x, x])], r.role || '', null)}</select></label>
      <label><span>Categoria</span><select name="t_cat">${U.options([['', 'Tutte'], ...cats.map(x => [x, x])], r.category || '', null)}</select></label>
      <label><span class="target target-good"><b aria-hidden="true">✓</b>Verde</span><input type="number" inputmode="decimal" step="any" name="t_green" value="${esc(r.green)}"></label>
      <label><span class="target target-ok"><b aria-hidden="true">–</b>Giallo</span><input type="number" inputmode="decimal" step="any" name="t_yellow" value="${esc(r.yellow)}"></label>
      <button type="button" class="icon-btn danger" data-del-target aria-label="Rimuovi obiettivo">${icon('trash')}</button>
    </li>`;
  }

  function renderTestEditor(view, id) {
    const isNew = id === 'new';
    const t = isNew ? { better: 'higher', decimals: 1, trials: 1, aggregate: 'best', targets: [] } : S.test(id);
    if (!t) { view.innerHTML = U.empty('Test non trovato', 'Potrebbe essere stato eliminato.', '<a class="btn btn-primary" href="#/settings">Torna alle impostazioni</a>'); return; }
    view.innerHTML = `<form id="test-form" class="edit-form test-editor" novalidate>
      <section class="profile-card">
        <div class="section-head"><h2>Dati del test</h2></div>
        <div class="form-grid">
          <div class="field span-2"><label for="t_name">Nome del test <span class="req">*</span></label><input id="t_name" name="name" value="${esc(t.name)}" placeholder="Es. Sprint 10 m" autocomplete="off"></div>
          <div class="field"><label for="t_unit">Unità di misura <span class="req">*</span></label><input id="t_unit" name="unit" value="${esc(t.unit)}" placeholder="Es. s, cm, m, kg, bpm, punti" autocomplete="off"></div>
          <div class="field"><label for="t_cat">Categoria</label><input id="t_cat" name="category" value="${esc(t.category)}" placeholder="Es. Velocità" list="t_cats" autocomplete="off">
            <datalist id="t_cats">${[...new Set(S.data.tests.map(x => x.category).filter(Boolean))].map(c => `<option value="${esc(c)}">`).join('')}</datalist></div>
          <div class="field"><label for="t_better">Valutazione del risultato</label><select id="t_better" name="better">${U.options(Object.entries(BETTER), t.better, null)}</select></div>
          <div class="field"><label for="t_dec">Decimali mostrati</label><select id="t_dec" name="decimals">${U.options([0, 1, 2, 3].map(n => [n, String(n)]), t.decimals, null)}</select></div>
          <div class="field span-2"><label for="t_desc">Protocollo / descrizione</label><textarea id="t_desc" name="description" rows="3">${esc(t.description)}</textarea></div>
        </div>
      </section>
      <section class="profile-card">
        <div class="section-head"><h2>Prove</h2></div>
        <div class="form-grid">
          <div class="field"><label for="t_trials">Prove per rilevazione</label><select id="t_trials" name="trials">${U.options([1, 2, 3, 4, 5, 6].map(n => [n, n === 1 ? '1 prova' : `${n} prove`]), t.trials || 1, null)}</select></div>
          <div class="field" data-agg><label for="t_agg">Valore registrato</label><select id="t_agg" name="aggregate">${U.options([['best', 'La prova migliore'], ['avg', 'La media delle prove']], t.aggregate || 'best', null)}</select></div>
        </div>
      </section>
      <section class="profile-card" data-targets-card>
        <div class="section-head"><h2>Obiettivi</h2></div>
        <p class="muted intro" data-target-help></p>
        <ul class="target-list">${(t.targets || []).map(targetRow).join('')}</ul>
        <button type="button" class="btn btn-ghost" data-add-target>${icon('plus')}Aggiungi obiettivo</button>
      </section>
      <p class="form-error" role="alert" hidden></p>
      <div class="edit-bar">
        ${isNew ? '' : `<button type="button" class="btn btn-danger-ghost" data-delete>${icon('trash')}<span class="hide-sm">Elimina test</span></button>`}
        <span class="grow"></span>
        <a class="btn btn-ghost" href="#/settings">Annulla</a>
        <button type="submit" class="btn btn-primary">${icon('check')}Salva<span class="hide-sm"> test</span></button>
      </div>
    </form>`;
    const form = view.querySelector('form'), E = form.elements, list = form.querySelector('.target-list');
    const sync = () => {
      form.querySelector('[data-agg]').hidden = E.trials.value === '1' || E.better.value === 'none';
      const none = E.better.value === 'none', lower = E.better.value === 'lower';
      form.querySelector('[data-targets-card]').hidden = none;
      form.querySelector('[data-target-help]').textContent = lower
        ? 'Minore è meglio: verde se il valore è uguale o inferiore alla soglia verde, giallo fino alla soglia gialla, altrimenti rosso. La regola più specifica (ruolo e categoria) vince su quella generale.'
        : 'Maggiore è meglio: verde se il valore è uguale o superiore alla soglia verde, giallo dalla soglia gialla in su, altrimenti rosso. La regola più specifica (ruolo e categoria) vince su quella generale.';
    };
    E.trials.addEventListener('change', sync); E.better.addEventListener('change', sync); sync();
    form.querySelector('[data-add-target]').addEventListener('click', () => { list.insertAdjacentHTML('beforeend', targetRow()); list.lastElementChild.querySelector('input').focus(); });
    list.addEventListener('click', e => { if (e.target.closest('[data-del-target]')) e.target.closest('li').remove(); });
    form.querySelector('[data-delete]')?.addEventListener('click', async () => {
      const n = S.data.evaluations.filter(e => e.testId === t.id).length;
      if (!await U.confirm(`Eliminare il test "${t.name}"?${n ? ` Verranno eliminate anche ${n} valutazioni.` : ''}`)) return;
      GC.go('#/settings'); S.remove('tests', t.id); U.toast('Test eliminato');
    });
    form.addEventListener('submit', e => {
      e.preventDefault();
      const err = form.querySelector('.form-error');
      const num = v => v === '' ? null : Number(v);
      const targets = [...list.children].map(li => ({
        role: li.querySelector('[name=t_role]').value, category: li.querySelector('[name=t_cat]').value,
        green: num(li.querySelector('[name=t_green]').value), yellow: num(li.querySelector('[name=t_yellow]').value)
      })).filter(r => r.green != null || r.yellow != null);
      const o = { name: E.name.value.trim(), unit: E.unit.value.trim(), category: E.category.value.trim(), better: E.better.value,
        decimals: Number(E.decimals.value), description: E.description.value.trim(), trials: Number(E.trials.value), aggregate: E.aggregate.value, targets };
      if (!o.name || !o.unit) { err.textContent = 'Inserisci nome e unità di misura.'; err.hidden = false; return; }
      const lower = o.better === 'lower';
      const bad = targets.find(r => r.green != null && r.yellow != null && (lower ? r.yellow < r.green : r.yellow > r.green));
      if (bad) { err.textContent = lower ? 'Con "minore è meglio" la soglia gialla deve essere uguale o superiore alla verde.' : 'Con "maggiore è meglio" la soglia gialla deve essere uguale o inferiore alla verde.'; err.hidden = false; return; }
      if (isNew) S.upsert('tests', o); else S.upsert('tests', { ...t, ...o });
      U.toast(isNew ? 'Test creato' : 'Test salvato');
      GC.go('#/settings');
    });
  }

  function testsTab() {
    const list = S.data.tests;
    return `<p class="muted intro">I test compaiono nella pagina Valutazioni, ciascuno con unità di misura, numero di prove e obiettivi.</p>
      ${list.length ? `<ul class="set-list" data-sort="tests">${list.map(t => `<li>
        ${U.dragHandle(t.name)}
        <span class="unit-pill">${esc(t.unit)}</span>
        <a class="set-main" href="#/settings/test/${t.id}"><span class="set-title">${esc(t.name)}</span>
          <span class="set-sub">${esc([t.category, BETTER[t.better], (t.trials || 1) > 1 ? `${t.trials} prove` : '', t.targets?.length ? `${t.targets.length} ${t.targets.length === 1 ? 'obiettivo' : 'obiettivi'}` : ''].filter(Boolean).join(', '))}</span></a></li>`).join('')}</ul>` : U.empty('Nessun test', 'Crea il primo test di valutazione.')}
      <a class="btn btn-primary" href="#/settings/test/new">${icon('plus')}Nuovo test</a>`;
  }

  /* ---------- Criteri tecnico-tattici ---------- */
  function criteriaTab() {
    const list = S.data.criteria, groups = [...new Set(list.map(c => c.group))];
    return `<p class="muted intro">Le voci della valutazione tecnico-tattica, con voto da 1 a 10. I gruppi servono a ordinare la scheda e il radar. Modifica nome e gruppo direttamente nei campi.</p>
      <form class="add-inline criteria-add" data-add-crit>
        <input name="name" placeholder="Nuova voce, es. Primo controllo" aria-label="Nome voce" autocomplete="off">
        <input name="group" placeholder="Gruppo" aria-label="Gruppo" list="crit-groups" autocomplete="off" value="${esc(groups[0] || '')}">
        <datalist id="crit-groups">${groups.map(g => `<option value="${esc(g)}">`).join('')}</datalist>
        <button class="btn btn-primary" type="submit">${icon('plus')}Aggiungi</button>
      </form>
      <ul class="set-list" data-sort="criteria">${list.map((c, i) => `<li class="crit-row">
        ${U.dragHandle(c.name)}
        <input class="crit-name" data-crit-name="${i}" value="${esc(c.name)}" aria-label="Nome voce">
        <input class="crit-group" data-crit-group="${i}" value="${esc(c.group)}" list="crit-groups" aria-label="Gruppo di ${esc(c.name)}">
        <span class="reorder">
          <button class="icon-btn danger" data-cdel="${i}" aria-label="Elimina ${esc(c.name)}">${icon('trash')}</button>
        </span></li>`).join('')}</ul>`;
  }


  /* ---------- Squadre ---------- */
  function openTeam(t) {
    const isNew = !t; t = t || {};
    U.openSheet({
      title: isNew ? 'Nuova squadra' : t.name,
      body: `<div class="form-grid">
        <div class="field span-2"><label for="tm_name">Nome <span class="req">*</span></label><input id="tm_name" name="name" value="${esc(t.name)}" placeholder="Es. Under 15" autocomplete="off"></div>
        <div class="field"><label for="tm_cat">Categoria</label><input id="tm_cat" name="category" value="${esc(t.category)}" autocomplete="off"></div>
        <div class="field"><label for="tm_season">Stagione</label><input id="tm_season" name="season" value="${esc(t.season)}" placeholder="2026/27" autocomplete="off"></div>
        <div class="field span-2"><label for="tm_staff">Staff</label><textarea id="tm_staff" name="staff" rows="2" placeholder="Allenatore, preparatore, fisioterapista…">${esc(t.staff)}</textarea></div>
        ${U.fieldHTML({ key: 'photo', label: 'Foto della squadra', type: 'photo', shape: 'wide' }, t.photo)}
      </div>`,
      submitLabel: isNew ? 'Crea squadra' : 'Salva squadra',
      onSubmit(form) {
        const E = form.elements;
        const o = { name: E.name.value.trim(), category: E.category.value.trim(), season: E.season.value.trim(), staff: E.staff.value.trim(), photo: E.photo.value };
        if (!o.name) return 'Inserisci il nome della squadra.';
        S.upsert('teams', { ...t, ...o }); U.toast(isNew ? 'Squadra creata' : 'Squadra salvata');
      },
      danger: isNew ? null : {
        label: 'Elimina squadra', async onClick() {
          const n = S.data.players.filter(p => p.teamId === t.id).length;
          if (n) { U.toast(`Sposta o elimina prima i ${n} giocatori della squadra`); return false; }
          const ok = await U.confirm(`Eliminare la squadra "${t.name}"?`);
          if (ok) { S.remove('teams', t.id); U.toast('Squadra eliminata'); }
          return ok;
        }
      }
    });
  }

  function teamsTab() {
    return `<p class="muted intro">Trascina per cambiare l'ordine delle squadre nella pagina iniziale.</p>
      <ul class="set-list" data-sort="teams">${S.data.teams.map(t => {
      const n = S.data.players.filter(p => p.teamId === t.id).length;
      return `<li>${U.dragHandle(t.name)}${t.photo ? `<img class="set-thumb" src="${esc(t.photo)}" alt="">` : `<span class="unit-pill">${n}</span>`}<button class="set-main" data-team="${t.id}"><span class="set-title">${esc(t.name)}</span>
        <span class="set-sub">${esc([t.category, t.season].filter(Boolean).join(', ') || 'Nessun dettaglio')}, ${n} ${n === 1 ? 'giocatore' : 'giocatori'}</span></button></li>`;
    }).join('')}</ul>
      <button class="btn btn-primary" data-add-team>${icon('plus')}Nuova squadra</button>`;
  }

  /* ---------- Società ---------- */
  const SWATCHES = ['#1F6F4A', '#14213D', '#1E5AA8', '#B3302A', '#7A1F2B', '#6B2D8C', '#E0A000', '#111111'];
  function clubTab() {
    const c = S.data.club || {};
    return `<p class="muted intro">Nome, logo e colore della società compaiono nella pagina iniziale e nella pagina di ogni squadra.</p>
      <form id="club-form" class="profile-card club-form" novalidate>
        <div class="form-grid">
          <div class="field span-2"><label for="club_name">Nome della società</label><input id="club_name" name="name" value="${esc(c.name)}" placeholder="Es. ASD Polisportiva" autocomplete="organization"></div>
          ${U.fieldHTML({ key: 'logo', label: 'Logo', type: 'photo', shape: 'logo' }, c.logo)}
          <div class="field span-2"><label for="club_color">Colore della società</label>
            <div class="color-pick"><input type="color" id="club_color" name="color" value="${esc(c.color || '#1F6F4A')}">
              <span class="swatches">${SWATCHES.map(x => `<button type="button" class="swatch" data-swatch="${x}" style="background:${x}" aria-label="Usa il colore ${x}"></button>`).join('')}</span></div>
            <small class="hint">Colora la fascia in alto nella pagina iniziale e nella pagina della squadra.</small></div>
        </div>
        <div class="edit-bar"><span class="grow"></span><button type="submit" class="btn btn-primary">${icon('check')}Salva società</button></div>
      </form>`;
  }

  /* ---------- Anamnesi ---------- */
  function openQuestion(q) {
    const isNew = !q; q = q || { type: 'choice', options: [] };
    U.openSheet({
      title: isNew ? 'Nuova domanda' : 'Modifica domanda',
      body: `<div class="form-grid">
        <div class="field span-2"><label for="q_text">Domanda <span class="req">*</span></label><textarea id="q_text" name="text" rows="2">${esc(q.text)}</textarea></div>
        <div class="field span-2"><label for="q_type">Tipo di risposta</label><select id="q_type" name="type">${U.options([['choice', 'Scelta tra più risposte'], ['text', 'Testo libero']], q.type, null)}</select></div>
        <div class="field span-2" data-opts${q.type === 'choice' ? '' : ' hidden'}><label for="q_opts">Risposte possibili, una per riga</label><textarea id="q_opts" name="options" rows="5">${esc((q.options || []).join('\n'))}</textarea></div>
      </div>`,
      submitLabel: isNew ? 'Aggiungi domanda' : 'Salva domanda',
      onMount(form) { form.elements.type.addEventListener('change', e => { form.querySelector('[data-opts]').hidden = e.target.value !== 'choice'; }); },
      onSubmit(form) {
        const E = form.elements, text = E.text.value.trim(), type = E.type.value;
        const options = E.options.value.split('\n').map(x => x.trim()).filter(Boolean);
        if (!text) return 'Scrivi la domanda.';
        if (type === 'choice' && options.length < 2) return 'Inserisci almeno due risposte possibili.';
        const o = { ...q, id: q.id || S.uid(), text, type, options: type === 'choice' ? options : [] };
        const list = S.data.anamnesis;
        if (isNew) list.push(o); else list[list.indexOf(q)] = o;
        S.save(); U.toast(isNew ? 'Domanda aggiunta' : 'Domanda salvata');
      },
      danger: isNew ? null : {
        label: 'Elimina domanda', async onClick() {
          const ok = await U.confirm('Eliminare la domanda? Le risposte già date non saranno più mostrate.');
          if (ok) { S.data.anamnesis = S.data.anamnesis.filter(x => x !== q); S.save(); U.toast('Domanda eliminata'); }
          return ok;
        }
      }
    });
  }
  function anamnesisTab() {
    const list = S.data.anamnesis;
    return `<p class="muted intro">Le domande dell'anamnesi sportiva compaiono nella scheda di ogni giocatore. Trascina per cambiarne l'ordine.</p>
      ${list.length ? `<ul class="set-list" data-sort="anamnesis">${list.map((q, i) => `<li>${U.dragHandle(q.text)}
        <button class="set-main" data-q="${i}"><span class="set-title">${esc(q.text)}</span>
          <span class="set-sub">${q.type === 'choice' ? 'Scelta: ' + esc(q.options.join(', ')) : 'Testo libero'}</span></button></li>`).join('')}</ul>`
        : U.empty('Nessuna domanda', 'Aggiungi le domande da fare ai giocatori a inizio stagione.')}
      <button class="btn btn-primary" data-add-q>${icon('plus')}Nuova domanda</button>`;
  }

  /* ---------- Ruoli ---------- */
  function rolesTab() {
    const list = S.data.roles;
    return `<p class="muted intro">Ruoli disponibili nella scheda giocatore. L'ordine qui decide l'ordine nella rosa, dentro ogni reparto (portieri, difensori, centrocampisti, attaccanti). Eliminare un ruolo non modifica i giocatori a cui è già assegnato.</p>
      <form class="add-inline" data-add-role><input name="role" placeholder="Nuovo ruolo, es. Regista" aria-label="Nuovo ruolo" autocomplete="off"><button class="btn btn-primary" type="submit">${icon('plus')}Aggiungi</button></form>
      <ul class="set-list" data-sort="roles">${list.map((r, i) => `<li>
        ${U.dragHandle(r)}
        <span class="set-main static"><span class="set-title">${esc(r)}</span></span>
        <span class="reorder">
          <button class="icon-btn danger" data-rdel="${i}" aria-label="Elimina ${esc(r)}">${icon('trash')}</button>
        </span></li>`).join('')}</ul>`;
  }

  /* ---------- Dati ---------- */
  function dataTab() {
    const d = S.data, sync = GC.sync?.status();
    const syncText = { synced: 'Tutte le modifiche sono salvate online.', syncing: 'Salvataggio in corso…', loading: 'Caricamento dei dati…',
      pending: 'Ci sono modifiche in attesa di essere salvate online.', offline: 'Sei offline: le modifiche restano su questo dispositivo e partono appena torna la connessione.',
      error: `Ultimo salvataggio non riuscito: ${esc(GC.sync?.error() || '')}. Riproverò automaticamente.` }[sync] || '';
    return `<section class="account">
        <div><p class="account-label">Account</p><p class="account-email">${esc(GC.auth?.email || '')}</p><p class="muted small">${syncText}</p></div>
        <div class="account-actions">
          ${sync === 'error' || sync === 'pending' ? `<button class="btn btn-ghost" data-sync>Salva ora</button>` : ''}
          <button class="btn btn-ghost" data-pw-open aria-expanded="${!!state.pwOpen}" aria-controls="pw-form">Imposta password</button>
          <button class="btn btn-ghost" data-logout>Esci</button>
        </div>
        ${state.pwOpen ? `<form id="pw-form" class="pw-form" novalidate>
          <p class="muted small">Con una password entri con email e password, senza aspettare il link via email.</p>
          <div class="pw-fields">
            <div class="field"><label for="pw-new">Nuova password</label><input id="pw-new" name="password" type="password" autocomplete="new-password" minlength="8" required></div>
            <div class="field"><label for="pw-confirm">Ripeti la password</label><input id="pw-confirm" name="confirm" type="password" autocomplete="new-password" minlength="8" required></div>
          </div>
          <p class="muted small">Almeno 8 caratteri.</p>
          ${state.pwError ? `<p class="form-error" role="alert">${esc(state.pwError)}</p>` : ''}
          <div class="pw-actions">
            <button class="btn btn-ghost" type="button" data-pw-cancel>Annulla</button>
            <button class="btn btn-primary" type="submit"${state.pwBusy ? ' disabled' : ''}>${icon('check')}${state.pwBusy ? 'Salvataggio…' : 'Salva password'}</button>
          </div>
        </form>` : ''}
      </section>
      <p class="muted intro">I dati sono salvati nel tuo account e restano disponibili offline su questo dispositivo. Il backup è una copia in un file, utile da archiviare o da reimportare.</p>
      <div class="tiles">
        <div class="tile"><strong>${d.players.length}</strong><span>giocatori</span></div>
        <div class="tile"><strong>${d.evaluations.length}</strong><span>valutazioni</span></div>
        <div class="tile"><strong>${d.injuries.length}</strong><span>infortuni</span></div>
      </div>
      <div class="data-actions">
        <button class="btn btn-primary" data-export>${icon('download')}Esporta backup</button>
        <label class="btn btn-ghost">Importa backup<input type="file" accept="application/json,.json" data-import hidden></label>
        <button class="btn btn-ghost" data-demo>Carica dati di esempio</button>
        <button class="btn btn-danger-ghost" data-reset>${icon('trash')}Cancella tutti i dati</button>
      </div>`;
  }

  GC.pages.settings = {
    openTeam: (...a) => openTeam(...a),
    back: ([sub]) => sub === 'test' ? '#/settings' : GC.store.team(GC.teamId) ? '#/team' : '#/home',
    title: ([sub, id]) => sub === 'test' ? (id === 'new' ? 'Nuovo test' : 'Modifica test') : 'Impostazioni',
    actions: ([sub]) => sub === 'test' ? `<button type="submit" form="test-form" class="btn btn-primary">${icon('check')}<span class="hide-xs">Salva</span></button>` : '',
    render(view, [sub, id] = []) {
      if (sub === 'test') return renderTestEditor(view, id);
      const TABS = { club: ['🏟️ Società', clubTab], teams: ['Squadre', teamsTab], fields: ['Campi', fieldsTab], anamnesis: ['📋 Anamnesi', anamnesisTab],
        tests: ['Test', testsTab], criteria: ['Criteri', criteriaTab], roles: ['Ruoli', rolesTab], data: ['Account e backup', dataTab] };
      // #/settings/club apre direttamente una scheda.
      if (sub && TABS[sub]) { state.tab = sub; history.replaceState(null, '', '#/settings'); }
      const tabs = Object.entries(TABS).map(([k, [l]]) => [k, l]);
      const body = TABS[state.tab][1]();
      view.innerHTML = `<div class="segmented scroll" role="tablist" aria-label="Sezione">
        ${tabs.map(([k, l]) => `<button role="tab" aria-selected="${state.tab === k}" data-tab="${k}">${l}</button>`).join('')}</div>
        <div class="settings-body">${body}</div>`;

      const bindSort = (k, arr) => U.sortable(view.querySelector(`[data-sort="${k}"]`), (i, j) => { U.moveItem(arr(), i, j); S.save(); });
      bindSort('fields', () => S.data.fields[state.page]);
      bindSort('tests', () => S.data.tests);
      bindSort('criteria', () => S.data.criteria);
      bindSort('roles', () => S.data.roles);
      bindSort('teams', () => S.data.teams);
      bindSort('anamnesis', () => S.data.anamnesis);

      view.addEventListener('submit', async e => {
        if (e.target.id === 'club-form') {
          e.preventDefault();
          const E = e.target.elements;
          S.data.club = { name: E.name.value.trim(), color: E.color.value, logo: E.logo.value };
          S.save(); return U.toast('Società salvata');
        }
        if (e.target.id !== 'pw-form') return;
        e.preventDefault();
        const { password, confirm } = e.target.elements;
        if (password.value.length < 8) { state.pwError = 'La password deve avere almeno 8 caratteri.'; return GC.refresh(); }
        if (password.value !== confirm.value) { state.pwError = 'Le due password non coincidono.'; return GC.refresh(); }
        if (!navigator.onLine) { state.pwError = 'Serve la connessione per cambiare la password.'; return GC.refresh(); }
        state.pwBusy = true; state.pwError = ''; GC.refresh();
        const { error } = await GC.sync.setPassword(password.value);
        state.pwBusy = false;
        if (error) state.pwError = /same|different/i.test(error.message) ? 'La nuova password deve essere diversa da quella attuale.'
          : /weak|short|characters/i.test(error.message) ? 'Password troppo debole: usa più caratteri, numeri e simboli.'
          : `Password non salvata: ${error.message}`;
        else { state.pwOpen = false; U.toast('Password salvata'); }
        GC.refresh();
      });

      view.addEventListener('click', async e => {
        const b = e.target.closest('button, [data-tab]'); if (!b) return;
        const ds = b.dataset, F = S.data.fields[state.page];
        if (ds.tab) { state.tab = ds.tab; return GC.refresh(); }
        if (ds.page) { state.page = ds.page; return GC.refresh(); }
        if (ds.edit) return openField(state.page, F[+ds.edit]);
        if ('addField' in ds) return openField(state.page);
        if (ds.swatch) { const c = view.querySelector('#club_color'); c.value = ds.swatch; c.dispatchEvent(new Event('input', { bubbles: true })); return; }
        if (ds.q) return openQuestion(S.data.anamnesis[+ds.q]);
        if ('addQ' in ds) return openQuestion();
        const C = S.data.criteria;
        if (ds.cdel) {
          if (!await U.confirm(`Eliminare la voce "${C[+ds.cdel].name}"? I voti già dati per questa voce non saranno più mostrati.`)) return;
          C.splice(+ds.cdel, 1); S.save(); return U.toast('Voce eliminata');
        }
        if (ds.team) return openTeam(S.team(ds.team));
        if ('addTeam' in ds) return openTeam();
        if (ds.rdel) { S.data.roles.splice(+ds.rdel, 1); S.save(); return U.toast('Ruolo eliminato'); }
        if ('pwOpen' in ds) { state.pwOpen = !state.pwOpen; state.pwError = ''; GC.refresh(); if (state.pwOpen) view.querySelector('#pw-new')?.focus(); return; }
        if ('pwCancel' in ds) { state.pwOpen = false; state.pwError = ''; return GC.refresh(); }
        if ('logout' in ds) {
          if (GC.sync.status() !== 'synced' && !(await U.confirm('Alcune modifiche non sono ancora salvate online e andranno perse uscendo. Uscire comunque?', 'Esci'))) return;
          await GC.sync.signOut(); return;
        }
        if ('sync' in ds) { if (await GC.sync.flush()) U.toast('Modifiche salvate online'); return; }
        if ('export' in ds) { U.download(`monolith_backup_${U.today()}.json`, JSON.stringify(S.data, null, 2), 'application/json'); return U.toast('Backup esportato'); }
        if ('demo' in ds) { S.loadDemo(); return U.toast('Dati di esempio caricati'); }
        if ('reset' in ds) {
          if (await U.confirm('Cancellare tutti i dati? Squadre, giocatori, infortuni, valutazioni e impostazioni torneranno ai valori iniziali. Esporta prima un backup se vuoi conservarli.', 'Cancella tutto')) { S.reset(); U.toast('Dati cancellati'); }
        }
      });
      view.querySelector('[data-add-crit]')?.addEventListener('submit', e => {
        e.preventDefault();
        const E = e.target.elements, name = E.name.value.trim(), group = E.group.value.trim() || 'Generale';
        if (!name) return E.name.focus();
        S.data.criteria.push({ id: S.uid(), name, group }); S.save(); U.toast('Voce aggiunta');
        document.querySelector('[data-add-crit] input')?.focus();
      });
      view.querySelectorAll('[data-crit-name], [data-crit-group]').forEach(inp => inp.addEventListener('change', () => {
        const c = S.data.criteria[+(inp.dataset.critName ?? inp.dataset.critGroup)];
        const v = inp.value.trim(); if (!v) { inp.value = 'critName' in inp.dataset ? c.name : c.group; return; }
        if ('critName' in inp.dataset) c.name = v; else c.group = v;
        S.save(); U.toast('Voce aggiornata');
      }));
      view.querySelectorAll('[data-toggle]').forEach(c => c.addEventListener('change', () => { S.data.fields[state.page][+c.dataset.toggle].enabled = c.checked; S.save(); }));
      view.querySelector('[data-add-role]')?.addEventListener('submit', e => {
        e.preventDefault();
        const v = e.target.elements.role.value.trim(); if (!v) return;
        if (S.data.roles.includes(v)) return U.toast('Ruolo già presente');
        S.data.roles.push(v); S.save(); U.toast('Ruolo aggiunto');
        document.querySelector('[data-add-role] input')?.focus();
      });
      view.querySelector('[data-import]')?.addEventListener('change', async e => {
        const file = e.target.files[0]; if (!file) return;
        try {
          const d = JSON.parse(await file.text());
          if (!d || !Array.isArray(d.players) || !d.fields) throw new Error('formato');
          if (await U.confirm(`Importare il backup "${file.name}"? I dati attuali verranno sostituiti.`, 'Importa')) { S.replace(d); U.toast('Backup importato'); }
        } catch { U.toast('File non valido: seleziona un backup esportato da Monolith'); }
        e.target.value = '';
      });
    }
  };
})();

// Aggiorna il riquadro Account quando cambia lo stato del salvataggio online.
// Non si aggiorna mentre il modulo della password è aperto, per non cancellare ciò che si sta scrivendo.
document.addEventListener('gc:sync', () => { if (document.querySelector('.account') && !document.querySelector('#pw-form')) window.GC.refresh(); });
