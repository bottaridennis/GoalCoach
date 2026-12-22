/* Accesso con magic link. Finché non si è autenticati l'app non legge né mostra dati. */
(function () {
  const GC = window.GC, U = GC.ui, { esc, icon } = U;
  const state = { sentTo: '', error: '', busy: false };

  GC.pages.login = {
    noTeam: true,
    title: 'Accedi',
    render(view) {
      const loading = GC.auth?.state === 'loading';
      view.innerHTML = `
        <div class="login">
          <div class="brand home-brand"><span class="brand-mark" aria-hidden="true"></span><span>GoalCoach</span></div>
          ${loading ? '<p class="muted login-wait">Controllo dell\'accesso…</p>' : state.sentTo ? `
            <h1 class="home-title">Controlla la posta</h1>
            <p class="login-text">Abbiamo inviato un link di accesso a <strong>${esc(state.sentTo)}</strong>. Aprilo da questo dispositivo per entrare.</p>
            <p class="muted small">Non è arrivato? Guarda nello spam, oppure <button class="link" data-retry>usa un altro indirizzo</button>.</p>`
          : `
            <h1 class="home-title">Accedi</h1>
            <p class="login-text">Inserisci la tua email: riceverai un link per entrare, senza password.</p>
            <form class="login-form" novalidate>
              <label for="login-email" class="field-label">Email</label>
              <input id="login-email" name="email" type="email" autocomplete="email" inputmode="email" required placeholder="nome@esempio.it">
              ${state.error ? `<p class="form-error" role="alert">${esc(state.error)}</p>` : ''}
              <button class="btn btn-primary" type="submit"${state.busy ? ' disabled' : ''}>${icon('check')}${state.busy ? 'Invio in corso…' : 'Invia link di accesso'}</button>
            </form>`}
        </div>`;
      view.querySelector('[data-retry]')?.addEventListener('click', () => { state.sentTo = ''; GC.refresh(); });
      const form = view.querySelector('.login-form');
      if (!form) return;
      form.elements.email.focus();
      form.addEventListener('submit', async e => {
        e.preventDefault();
        const email = form.elements.email.value.trim();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { state.error = 'Inserisci un indirizzo email valido.'; return GC.refresh(); }
        state.busy = true; state.error = ''; GC.refresh();
        const { error } = await GC.sync.signIn(email);
        state.busy = false;
        if (error) state.error = /signup|not allowed|disabled/i.test(error.message)
          ? 'Questo indirizzo non è autorizzato ad accedere.'
          : `Invio non riuscito: ${error.message}`;
        else state.sentTo = email;
        GC.refresh();
      });
    }
  };
})();
