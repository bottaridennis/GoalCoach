/* Accesso con email e password; il link via email resta per il primo accesso o la password dimenticata.
 * Finché non si è autenticati l'app non legge né mostra dati. */
(function () {
  const GC = window.GC, U = GC.ui, { esc, icon } = U;
  // mode: 'password' | 'link' | 'sent'
  const state = { mode: 'password', email: '', error: '', busy: false };
  const validEmail = e => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);

  function errorText(err) {
    const m = err?.message || '';
    if (/invalid login credentials/i.test(m)) return 'Email o password non corretti.';
    if (/email not confirmed/i.test(m)) return 'Email non ancora confermata: usa il link via email per il primo accesso.';
    if (/rate limit/i.test(m)) return 'Troppe richieste in poco tempo: riprova tra qualche minuto.';
    if (/signup|not allowed|disabled/i.test(m)) return 'Questo indirizzo non è autorizzato ad accedere.';
    if (/fetch|network/i.test(m)) return 'Nessuna connessione: controlla la rete e riprova.';
    return `Accesso non riuscito: ${m}`;
  }

  const emailField = `<label for="login-email" class="field-label">Email</label>
    <input id="login-email" name="email" type="email" autocomplete="username" inputmode="email" required placeholder="nome@esempio.it">`;
  const errorHTML = () => state.error ? `<p class="form-error" role="alert">${esc(state.error)}</p>` : '';

  function body() {
    if (GC.auth?.state === 'loading') return '<p class="muted login-wait">Controllo dell\'accesso…</p>';
    if (state.mode === 'sent') return `
      <h1 class="home-title">Controlla la posta</h1>
      <p class="login-text">Abbiamo inviato un link di accesso a <strong>${esc(state.email)}</strong>. Aprilo da questo dispositivo e con questo browser.</p>
      <p class="muted small">Non è arrivato? Guarda nello spam, oppure <button class="link" type="button" data-mode="password">torna all'accesso con password</button>.</p>`;
    if (state.mode === 'link') return `
      <h1 class="home-title">Accedi con un link</h1>
      <p class="login-text">Per il primo accesso o se hai dimenticato la password: ricevi un link che ti fa entrare. Poi potrai impostare la password in Impostazioni.</p>
      <form class="login-form" data-form="link" novalidate>
        ${emailField}
        ${errorHTML()}
        <button class="btn btn-primary" type="submit"${state.busy ? ' disabled' : ''}>${icon('check')}${state.busy ? 'Invio in corso…' : 'Invia link di accesso'}</button>
      </form>
      <p class="login-alt"><button class="link" type="button" data-mode="password">Accedi con email e password</button></p>`;
    return `
      <h1 class="home-title">Accedi</h1>
      <form class="login-form" data-form="password" novalidate>
        ${emailField}
        <label for="login-password" class="field-label">Password</label>
        <div class="pw-wrap">
          <input id="login-password" name="password" type="password" autocomplete="current-password" required>
          <button class="link pw-toggle" type="button" data-toggle-pw aria-controls="login-password">Mostra</button>
        </div>
        ${errorHTML()}
        <button class="btn btn-primary" type="submit"${state.busy ? ' disabled' : ''}>${icon('check')}${state.busy ? 'Accesso in corso…' : 'Accedi'}</button>
      </form>
      <p class="login-alt">Primo accesso o password dimenticata? <button class="link" type="button" data-mode="link">Ricevi un link via email</button></p>`;
  }

  GC.pages.login = {
    noTeam: true,
    title: 'Accedi',
    render(view) {
      view.innerHTML = `<div class="login">
        <div class="brand home-brand"><span class="brand-mark" aria-hidden="true"></span><span>GoalCoach</span></div>
        ${body()}
      </div>`;
      view.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => {
        state.mode = b.dataset.mode; state.error = ''; GC.refresh();
      }));
      view.querySelector('[data-toggle-pw]')?.addEventListener('click', e => {
        const pw = view.querySelector('#login-password'), show = pw.type === 'password';
        pw.type = show ? 'text' : 'password';
        e.currentTarget.textContent = show ? 'Nascondi' : 'Mostra';
      });
      const form = view.querySelector('.login-form');
      if (!form) return;
      form.elements.email.value = state.email;
      (state.email && form.elements.password ? form.elements.password : form.elements.email).focus();
      form.addEventListener('submit', async e => {
        e.preventDefault();
        state.email = form.elements.email.value.trim();
        const password = form.elements.password?.value || '';
        if (!validEmail(state.email)) { state.error = 'Inserisci un indirizzo email valido.'; return GC.refresh(); }
        if (form.dataset.form === 'password' && !password) { state.error = 'Inserisci la password.'; return GC.refresh(); }
        state.busy = true; state.error = ''; GC.refresh();
        const { error } = form.dataset.form === 'password'
          ? await GC.sync.signInWithPassword(state.email, password)
          : await GC.sync.signIn(state.email);
        state.busy = false;
        if (error) state.error = errorText(error);
        else if (form.dataset.form === 'link') state.mode = 'sent';
        // Con la password l'accesso riuscito porta direttamente nell'app (onAuthStateChange).
        GC.refresh();
      });
    }
  };
})();
