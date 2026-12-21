(function () {
  const GC = window.GC, S = GC.store, U = GC.ui, { esc, icon } = U;
  const state = { status: 'active', team: 'all', q: '' };

  function openInjury(inj) {
    const fields = S.fields('injuries');
    const isNew = !inj?.id;
    inj = { date: U.today(), ...inj };
    U.openSheet({
      title: isNew ? 'Nuovo infortunio' : `Infortunio di ${S.playerName(inj.playerId)}`,
      body: U.formHTML(fields, inj),
      submitLabel: isNew ? 'Registra infortunio' : 'Salva modifiche',
      onSubmit(form) {
        const o = U.readForm(form, fields);
        const err = U.validate(o, fields); if (err) return err;
        if (o.returnDate && o.returnDate < o.date) return 'Il rientro effettivo non può precedere la data dell\'infortunio.';
        S.upsert('injuries', { ...inj, ...o });
        U.toast(isNew ? 'Infortunio registrato' : 'Modifiche salvate');
      },
      danger: isNew ? null : {
        label: 'Elimina', async onClick() {
          const ok = await U.confirm('Eliminare questo infortunio dallo storico?');
          if (ok) { S.remove('injuries', inj.id); U.toast('Infortunio eliminato'); }
          return ok;
        }
      }
    });
  }

  function row(i) {
    const p = S.player(i.playerId), active = S.isActiveInjury(i);
    const end = active ? U.today() : i.returnDate;
    const days = Math.max(0, U.daysBetween(i.date, end));
    const what = [i.type, i.bodyPart, i.side].filter(Boolean).map(esc).join(', ');
    let status;
    if (!active) status = `<span class="badge">Rientrato il ${U.fmtDate(i.returnDate)}</span>`;
    else if (i.expectedReturn) status = `<span class="badge badge-red">Rientro previsto ${U.fmtDate(i.expectedReturn)}</span>`;
    else status = `<span class="badge badge-red">In corso</span>`;
    return `<li class="inj-row${active ? ' is-active' : ''}" data-id="${i.id}" tabindex="0">
      <div class="inj-days"><strong>${days}</strong><span>${days === 1 ? 'giorno' : 'giorni'}</span></div>
      <div class="inj-main">
        <span class="inj-name">${esc(S.playerName(p))}</span>
        <span class="inj-what">${what || 'Dettagli non specificati'}</span>
        <span class="inj-meta">Dal ${U.fmtDate(i.date)}${i.severity ? `, gravità ${esc(i.severity.toLowerCase())}` : ''}</span>
      </div>
      <div class="inj-side">${status}${active ? `<button class="btn btn-sm btn-ghost" data-return="${i.id}">${icon('check')}Rientrato oggi</button>` : ''}</div>
    </li>`;
  }

  function listHTML() {
    const q = state.q.toLowerCase();
    const list = S.data.injuries.filter(i => {
      const p = S.player(i.playerId);
      if (p?.teamId !== GC.teamId) return false;
      if (state.status === 'active' && !S.isActiveInjury(i)) return false;
      if (state.status === 'closed' && S.isActiveInjury(i)) return false;
      return !q || `${p?.firstName} ${p?.lastName} ${i.type} ${i.bodyPart}`.toLowerCase().includes(q);
    }).sort((a, b) => b.date.localeCompare(a.date));
    if (!S.data.injuries.length) return U.empty('Nessun infortunio registrato', 'Quando un giocatore si infortuna, registralo qui: comparirà come indisponibile nella rosa.',
      `<button class="btn btn-primary" data-new>${icon('plus')}Registra infortunio</button>`);
    if (!list.length) return U.empty(state.status === 'active' ? 'Nessun infortunio in corso' : 'Nessun risultato', state.status === 'active' ? 'Tutta la rosa è disponibile.' : 'Nessun infortunio corrisponde ai filtri.');
    return `<ul class="inj-list">${list.map(row).join('')}</ul>`;
  }

  GC.pages.injuries = {
    title: 'Storico infortuni',
    actions: `<button class="btn btn-primary" data-new>${icon('plus')}<span class="hide-xs">Nuovo infortunio</span></button>`,
    render(view) {
      const active = S.data.injuries.filter(i => S.isActiveInjury(i)).length;
      view.innerHTML = `
        <div class="segmented" role="tablist" aria-label="Stato">
          ${[['active', `In corso (${active})`], ['closed', 'Conclusi'], ['all', 'Tutti']].map(([k, l]) => `<button role="tab" aria-selected="${state.status === k}" data-status="${k}">${l}</button>`).join('')}
        </div>
        <div class="toolbar">
          <label class="search">${icon('search')}<input type="search" placeholder="Cerca giocatore o zona" value="${esc(state.q)}" aria-label="Cerca"></label>
        </div>
        <div data-list>${listHTML()}</div>`;
      const list = view.querySelector('[data-list]');
      view.querySelectorAll('[data-status]').forEach(b => b.addEventListener('click', () => { state.status = b.dataset.status; GC.refresh(); }));
      view.querySelector('input[type=search]').addEventListener('input', e => { state.q = e.target.value; list.innerHTML = listHTML(); });
      view.addEventListener('click', e => {
        const r = e.target.closest('[data-return]');
        if (r) { const i = S.data.injuries.find(x => x.id === r.dataset.return); S.upsert('injuries', { ...i, returnDate: U.today() }); return U.toast('Rientro registrato'); }
        if (e.target.closest('[data-new]')) return openInjury();
        const li = e.target.closest('.inj-row'); if (li) openInjury(S.data.injuries.find(x => x.id === li.dataset.id));
      });
      view.addEventListener('keydown', e => {
        const li = e.target.closest?.('.inj-row');
        if (li && e.key === 'Enter' && e.target === li) openInjury(S.data.injuries.find(x => x.id === li.dataset.id));
      });
    },
    onAction(e) { if (e.target.closest('[data-new]')) openInjury(); },
    openInjury
  };
})();
