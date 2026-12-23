/* Modulo del giocatore (#/r/<codice>): si apre dal link personale, senza account.
 * Mostra le sedute degli ultimi 3 giorni della sua squadra e chiede TQR (recupero) e RPE (fatica). */
(function () {
  const GC = window.GC, U = GC.ui, { esc } = U;
  const K = () => GC.scales;
  const state = { token: '', data: null, error: '', session: '', tqr: null, rpe: null, busy: false, sent: '' };

  async function load(token) {
    state.token = token; state.data = null; state.error = ''; state.sent = '';
    GC.refresh();
    try {
      const d = await GC.publicForm.form(token);
      if (!d) state.error = 'Questo link non è valido o è stato revocato. Chiedi un link nuovo al tuo allenatore.';
      else {
        state.data = d;
        const s = d.sessions[0];
        state.session = s?.id || '';
        state.tqr = s?.tqr ?? null; state.rpe = s?.rpe ?? null;
      }
    } catch {
      state.error = navigator.onLine ? 'Il modulo non si è caricato. Riprova tra poco.' : 'Sei offline: collegati a internet per compilare il modulo.';
    }
    GC.refresh();
  }

  const scaleHTML = (name, list, cur) => `<div class="scale-pick big" role="radiogroup" aria-label="${name === 'rpe' ? 'Fatica' : 'Recupero'}">
    ${[...list].reverse().map(x => `<label style="background:${x.bg};color:${x.ink}"><input type="radio" name="${name}" value="${x.v}"${cur === x.v ? ' checked' : ''}><strong>${x.v}</strong><span>${esc(x.label)}</span></label>`).join('')}
  </div>`;

  GC.pages.r = {
    public: true,
    noTeam: true,
    title: 'RPE-TQR',
    render(view, [token] = []) {
      if (token !== state.token) { load(token); return; }
      view.classList.add('public-form');
      if (!state.data && !state.error) { view.innerHTML = '<p class="muted center">Caricamento…</p>'; return; }
      if (state.error) { view.innerHTML = `<section class="profile-card public-card"><h1>😕 Link non disponibile</h1><p>${esc(state.error)}</p></section>`; return; }
      const d = state.data, s = d.sessions.find(x => x.id === state.session);
      if (!d.sessions.length) {
        view.innerHTML = `<section class="profile-card public-card"><h1>Ciao ${esc(d.first_name)} 👋</h1>
          <p>Non ci sono sedute degli ultimi 3 giorni da compilare. Torna qui dopo il prossimo allenamento.</p></section>`;
        return;
      }
      if (state.sent) {
        view.innerHTML = `<section class="profile-card public-card"><h1>Grazie ${esc(d.first_name)}! ✅</h1>
          <p>${esc(state.sent)}</p>
          ${d.sessions.length > 1 ? '<button class="btn btn-ghost" data-again>Compila un\'altra seduta</button>' : ''}</section>`;
        view.querySelector('[data-again]')?.addEventListener('click', () => { state.sent = ''; GC.refresh(); });
        return;
      }
      view.innerHTML = `<form class="public-card-form" novalidate>
        <section class="profile-card public-card">
          <h1>Ciao ${esc(d.first_name)} 👋</h1>
          <p class="muted">${esc(d.team)}. Bastano 10 secondi: rispondi in modo sincero, servono a dosare gli allenamenti.</p>
          ${d.sessions.length > 1 ? `<div class="field"><label for="r_s">Seduta</label><select id="r_s" name="session">${U.options(d.sessions.map(x => [x.id, `${x.kind} del ${U.fmtDate(x.date)}${x.rpe != null && x.tqr != null ? ' ✓' : ''}`]), state.session, null)}</select></div>`
            : `<p><strong>${esc(s.kind)} del ${U.fmtDate(s.date)}</strong></p>`}
        </section>
        <section class="profile-card public-card">
          <h2>😴 Recupero (TQR)</h2>
          <p class="muted">Prima della seduta, quanto ti sentivi recuperato?</p>
          ${scaleHTML('tqr', K().TQR, state.tqr)}
        </section>
        <section class="profile-card public-card">
          <h2>💪 Fatica (RPE)</h2>
          <p class="muted">Quanto è stata faticosa la seduta, nel complesso? Rispondi circa mezz'ora dopo la fine.</p>
          ${scaleHTML('rpe', K().RPE, state.rpe)}
        </section>
        <p class="form-error" role="alert" hidden></p>
        <button type="submit" class="btn btn-primary btn-block"${state.busy ? ' disabled' : ''}>${state.busy ? 'Invio…' : 'Invia'}</button>
      </form>`;
      const form = view.querySelector('form'), err = form.querySelector('.form-error');
      form.addEventListener('change', e => {
        if (e.target.name === 'session') {
          const x = d.sessions.find(y => y.id === e.target.value);
          state.session = x.id; state.tqr = x.tqr; state.rpe = x.rpe; GC.refresh();
        }
        if (e.target.name === 'tqr') state.tqr = Number(e.target.value);
        if (e.target.name === 'rpe') state.rpe = Number(e.target.value);
      });
      form.addEventListener('submit', async e => {
        e.preventDefault();
        if (state.tqr == null || state.rpe == null) { err.textContent = 'Scegli un valore sia per il recupero sia per la fatica.'; err.hidden = false; return; }
        state.busy = true; GC.refresh();
        try {
          const ok = await GC.publicForm.submit(state.token, state.session, state.tqr, state.rpe);
          if (!ok) throw new Error('rifiutato');
          const x = d.sessions.find(y => y.id === state.session); x.tqr = state.tqr; x.rpe = state.rpe;
          state.sent = `Hai inviato recupero ${state.tqr} e fatica ${state.rpe} per ${x.kind.toLowerCase()} del ${U.fmtDate(x.date)}. Puoi riaprire il link per correggere entro 3 giorni.`;
        } catch {
          state.busy = false; GC.refresh();
          const box = view.querySelector('.form-error');
          box.textContent = navigator.onLine ? 'Invio non riuscito: la seduta potrebbe essere troppo vecchia o il link revocato. Riprova.' : 'Sei offline: collegati a internet e premi di nuovo Invia.';
          box.hidden = false; return;
        }
        state.busy = false; GC.refresh();
      });
    }
  };
})();
