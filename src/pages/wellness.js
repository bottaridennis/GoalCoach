/* RPE-TQR: fatica della seduta (RPE di Borg 0–10) e recupero (TQR 6–20).
 * #/wellness                 sedute, carichi dei giocatori, link personali
 * #/wellness/new             nuova seduta          #/wellness/edit/<id>   modifica seduta
 * #/wellness/session/<id>    inserimento rapido per tutta la rosa
 * Carico della seduta = RPE × minuti (sRPE, in unità arbitrarie UA).
 * Rapporto carico acuto/cronico (ACWR) = carico degli ultimi 7 giorni / media settimanale degli ultimi 28. */
(function () {
  const GC = window.GC, S = GC.store, U = GC.ui, { esc, icon } = U;
  const K = () => GC.scales;
  const state = { tab: 'sessions', auto: true };
  const KINDS = ['Allenamento', 'Partita', 'Amichevole', 'Recupero', 'Altro'];
  const KIND_EMOJI = { Allenamento: '🏃', Partita: '⚽', Amichevole: '🤝', Recupero: '🧘', Altro: '📌' };

  const sessions = () => S.data.sessions.filter(s => s.teamId === GC.teamId).sort((a, b) => b.date.localeCompare(a.date));
  const rowOf = (sid, pid) => S.data.wellness.find(w => w.id === `${sid}:${pid}`);
  const minutesOf = (w, s) => w.minutes ?? s.minutes;
  const loadOf = (w, s) => (w.rpe == null ? null : w.rpe * minutesOf(w, s));
  const avg = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

  /* ---------- Carichi e avvisi per giocatore ---------- */
  function playerLoad(pid) {
    const today = U.today(), byId = new Map(S.data.sessions.map(s => [s.id, s]));
    const rows = S.data.wellness.filter(w => w.playerId === pid && byId.has(w.sessionId)).map(w => ({ w, s: byId.get(w.sessionId) }));
    const inRange = (from) => rows.filter(({ s }) => s.date > addDays(today, -from) && s.date <= today);
    const sum = l => l.reduce((a, { w, s }) => a + (loadOf(w, s) || 0), 0);
    const acute = sum(inRange(7)), chronic = sum(inRange(28)) / 4;
    const first = rows.map(({ s }) => s.date).sort()[0];
    // Con meno di 3 settimane di dati il rapporto non è affidabile.
    const acwr = chronic > 0 && first && first <= addDays(today, -21) ? acute / chronic : null;
    const withTqr = rows.filter(({ w }) => w.tqr != null).sort((a, b) => a.s.date.localeCompare(b.s.date));
    const lastTqr = withTqr[withTqr.length - 1];
    return { acute, chronic, acwr, lastTqr: lastTqr ? { v: lastTqr.w.tqr, date: lastTqr.s.date } : null };
  }
  function alerts(L) {
    const a = [];
    if (L.acwr != null && L.acwr > 1.5) a.push(['bad', '📈 Carico in forte aumento']);
    else if (L.acwr != null && L.acwr < 0.8) a.push(['warn', '📉 Carico basso']);
    if (L.lastTqr && L.lastTqr.v <= 12 && L.lastTqr.date >= addDays(U.today(), -3)) a.push(['bad', '😴 Recupero scarso']);
    return a;
  }
  const alertBadges = a => a.map(([k, l]) => `<span class="badge ${k === 'bad' ? 'badge-red' : 'badge-warn'}">${l}</span>`).join('');

  /* ---------- Elenco sedute ---------- */
  function sessionsTab() {
    const list = sessions(), ps = S.sortedPlayers(GC.teamId);
    if (!list.length) return U.empty('Nessuna seduta', 'Crea la prima seduta: poi inserisci RPE e TQR di ogni giocatore, o lascia che li inviino loro con il link personale.',
      `<a class="btn btn-primary" href="#/wellness/new">${icon('plus')}Nuova seduta</a>`);
    return `<ul class="session-list">${list.map(s => {
      const rows = S.data.wellness.filter(w => w.sessionId === s.id);
      const loads = rows.map(w => loadOf(w, s)).filter(v => v != null);
      const rpeAvg = avg(rows.map(w => w.rpe).filter(v => v != null)), tqrAvg = avg(rows.map(w => w.tqr).filter(v => v != null));
      return `<li><a class="session-row" href="#/wellness/session/${s.id}">
        <span class="sr-kind" aria-hidden="true">${KIND_EMOJI[s.kind] || '📌'}</span>
        <span class="sr-main"><strong>${esc(s.kind)} del ${U.fmtDate(s.date)}</strong>
          <span class="muted small">${s.minutes} min, ${rows.filter(w => w.rpe != null || w.tqr != null).length}/${ps.length} compilati${loads.length ? `, carico medio ${Math.round(avg(loads))} UA` : ''}</span></span>
        <span class="sr-vals"><span class="sr-val"><small>TQR</small>${tqrAvg == null ? '–' : U.fmtNum(tqrAvg, 1)}</span><span class="sr-val"><small>RPE</small>${rpeAvg == null ? '–' : U.fmtNum(rpeAvg, 1)}</span></span>
      </a></li>`;
    }).join('')}</ul>`;
  }

  /* ---------- Carichi ---------- */
  function weeklyTeam() {
    // Carico medio per giocatore nelle ultime 8 settimane (lunedì–domenica).
    const t = new Date(U.today() + 'T12:00:00'), monday = addDays(U.today(), -((t.getDay() + 6) % 7));
    const weeks = Array.from({ length: 8 }, (_, k) => addDays(monday, -7 * (7 - k)));
    const ss = sessions();
    const vals = weeks.map(w0 => {
      const w1 = addDays(w0, 7), inW = ss.filter(s => s.date >= w0 && s.date < w1);
      if (!inW.length) return null;
      const per = new Map();
      inW.forEach(s => S.data.wellness.filter(w => w.sessionId === s.id).forEach(w => { const l = loadOf(w, s); if (l != null) per.set(w.playerId, (per.get(w.playerId) || 0) + l); }));
      return per.size ? Math.round(avg([...per.values()])) : 0;
    });
    return { labels: weeks.map(w => U.fmtDate(w).slice(0, 5)), vals };
  }
  function loadTab() {
    const ps = S.orderPlayers(S.sortedPlayers(GC.teamId));
    if (!sessions().length) return U.empty('Nessun dato', 'I carichi compaiono dopo le prime sedute con RPE.');
    const W = weeklyTeam();
    return `<section class="profile-card">
        <div class="section-head"><h2>Carico medio della squadra per settimana</h2></div>
        ${GC.chart.monthLine(W.labels, W.vals, { unit: 'UA', name: 'Carico medio per giocatore, per settimana', full: true })}
        <p class="muted small">Somma di RPE × minuti delle sedute di ogni settimana (da lunedì), in media per giocatore; l'ultimo punto è la settimana in corso. UA = unità arbitrarie.</p>
      </section>
      <section class="profile-card">
        <div class="section-head"><h2>Giocatori</h2></div>
        <div class="table-wrap flat"><table class="table compact load-table">
          <thead><tr><th>Giocatore</th><th class="num">7 giorni</th><th class="num hide-sm">Media 28 gg</th><th class="num">Acuto/cronico</th><th class="num">Ultimo TQR</th><th class="hide-sm">Avvisi</th></tr></thead>
          <tbody>${ps.map(p => {
            const L = playerLoad(p.id), a = alerts(L);
            return `<tr><td><strong>${esc(S.playerName(p))}</strong><span class="show-sm">${alertBadges(a)}</span></td>
              <td class="num">${L.acute ? Math.round(L.acute) : '–'}</td>
              <td class="num hide-sm">${L.chronic ? Math.round(L.chronic) : '–'}</td>
              <td class="num">${L.acwr == null ? '<span class="muted" title="Servono almeno 3 settimane di dati">–</span>' : U.fmtNum(L.acwr, 2)}</td>
              <td class="num">${L.lastTqr ? K().chip('tqr', L.lastTqr.v) : '–'}</td>
              <td class="hide-sm">${alertBadges(a) || '<span class="muted">–</span>'}</td></tr>`;
          }).join('')}</tbody></table></div>
        <p class="muted small">Acuto/cronico tra 0,8 e 1,5: carico in linea con le settimane precedenti. Sopra 1,5 il rischio di infortunio aumenta; sotto 0,8 il giocatore si sta allenando meno del solito. Servono almeno 3 settimane di dati. TQR fino a 12 negli ultimi 3 giorni: recupero scarso.</p>
      </section>`;
  }

  /* ---------- Link personali ---------- */
  const newToken = () => { const b = crypto.getRandomValues(new Uint8Array(32)); return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const linkUrl = token => `${location.origin}${location.pathname}#/r/${token}`;
  /* Email: invio automatico a chi ha l'indirizzo nella scheda; gli altri finiscono in "Da inviare a mano". */
  const EMAIL_RE = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/i;
  const emailOf = p => String(p.email ?? '').trim();
  const linkOf = id => S.data.playerLinks.find(x => x.playerId === id);
  const msgText = p => `Ciao ${p.firstName}, da questo link puoi inserire il tuo recupero (TQR) e la fatica (RPE) dopo ogni seduta:`;
  // Cellulare per WhatsApp: solo cifre, con il prefisso italiano se manca.
  const waNumber = phone => {
    let d = String(phone ?? '').replace(/\D/g, '').replace(/^00/, '');
    if (/^3\d{8,9}$/.test(d)) d = '39' + d;
    return d.length >= 10 ? d : '';
  };
  const sentLabel = iso => { const d = new Date(iso); return `email inviata il ${d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' })}`; };
  const REASON = { 'no-email': 'Email mancante nella scheda', 'bad-email': 'Email non valida', 'no-link': 'Link non ancora online', 'not-found': 'Giocatore non ancora online' };

  function manualReason(p) {
    const fail = state.mail?.failed?.find(f => f.id === p.id);
    if (fail) return `Invio non riuscito: ${fail.error}`;
    if (!emailOf(p)) return REASON['no-email'];
    if (!EMAIL_RE.test(emailOf(p))) return `${REASON['bad-email']}: ${emailOf(p)}`;
    return '';
  }

  function linksTab() {
    const ps = S.orderPlayers(S.sortedPlayers(GC.teamId));
    const pending = GC.sync?.status() !== 'synced';
    const withMail = ps.filter(p => EMAIL_RE.test(emailOf(p)));
    const manual = ps.filter(p => manualReason(p));
    const r = state.mail;
    const result = r ? `<p class="mail-result" role="status">${r.sent.length ? `✅ Email inviata a ${r.sent.length} ${r.sent.length === 1 ? 'giocatore' : 'giocatori'}.` : ''}
        ${r.failed.length ? ` ⚠️ ${r.failed.length} non ${r.failed.length === 1 ? 'è partita' : 'sono partite'}: le trovi qui sotto.` : ''}
        ${r.skipped.filter(s => s.reason === 'no-link' || s.reason === 'not-found').length ? ' ⏳ Alcuni link non erano ancora online: riprova tra poco.' : ''}</p>` : '';

    const manualList = manual.length ? `<section class="mail-manual">
        <h3 class="section-title">✋ Da inviare a mano <span class="badge">${manual.length}</span></h3>
        <p class="muted intro">Per questi giocatori l'email non può partire. Mandagli tu il link (copialo, oppure usa WhatsApp o un'altra app), o aggiungi l'email nella loro scheda.</p>
        <ul class="set-list link-list manual-list">${manual.map(p => {
          const l = linkOf(p.id), wa = waNumber(p.phone);
          return `<li>${U.avatar(p, 'sm')}<span class="set-main static"><span class="set-title">${esc(S.playerName(p))}</span>
            <span class="set-sub warn">${esc(manualReason(p))}</span></span>
            <span class="row-gap">${l ? `
              <button class="btn btn-sm btn-ghost" data-copy="${p.id}">${icon('link')}<span class="hide-xs">Copia</span></button>
              ${wa ? `<a class="btn btn-sm btn-ghost" href="https://wa.me/${wa}?text=${encodeURIComponent(`${msgText(p)} ${linkUrl(l.token)}`)}" target="_blank" rel="noopener">💬<span class="hide-xs">WhatsApp</span></a>` : ''}
              <button class="btn btn-sm btn-ghost" data-share="${p.id}">${icon('share')}<span class="hide-xs">Invia</span></button>`
              : `<button class="btn btn-sm btn-primary" data-create="${p.id}">${icon('plus')}Crea link</button>`}
              <a class="btn btn-sm btn-ghost" href="#/player/${p.id}" aria-label="Apri la scheda di ${esc(S.playerName(p))}">${icon('mail')}<span class="hide-xs">Email</span></a></span>
            ${l ? `<input class="link-text" readonly value="${esc(linkUrl(l.token))}" aria-label="Link di ${esc(S.playerName(p))}" data-no-draft>` : ''}</li>`;
        }).join('')}</ul></section>` : '';

    return `<p class="muted intro">Ogni giocatore riceve un link personale: lo apre dal telefono, senza account, e indica TQR e RPE delle sedute degli ultimi 3 giorni. I valori arrivano qui da soli. Chi ha il link può solo compilare il proprio modulo; se un link finisce nelle mani sbagliate, revocalo e creane uno nuovo.</p>
      ${pending ? '<p class="notice">⏳ Alcune modifiche non sono ancora online: i link nuovi funzionano appena il salvataggio è completato.</p>' : ''}
      <section class="mail-card">
        <h3 class="section-title">✉️ Invio per email</h3>
        <p class="muted">${withMail.length
          ? `${withMail.length} ${withMail.length === 1 ? 'giocatore ha' : 'giocatori hanno'} l'email nella scheda: ricevono il link con un messaggio già scritto. I link mancanti si creano da soli.`
          : 'Nessun giocatore ha ancora l\'email nella scheda: aggiungila nei Dati del giocatore.'}
          ${manual.length ? ` ${manual.length} senza email valida: li trovi in "Da inviare a mano".` : ''}</p>
        ${withMail.length ? `<button class="btn btn-primary" data-mail-all ${state.sending ? 'disabled' : ''}>${icon('mail')}${state.sending ? 'Invio in corso…' : `Invia il link a ${withMail.length} ${withMail.length === 1 ? 'giocatore' : 'giocatori'}`}</button>` : ''}
        ${result}
      </section>
      ${manualList}
      <h3 class="section-title">📱 Tutti i link</h3>
      <ul class="set-list link-list">${ps.map(p => {
        const l = linkOf(p.id);
        const sub = !l ? 'Nessun link' : ['Link attivo', l.sentAt ? sentLabel(l.sentAt) : ''].filter(Boolean).join(', ');
        return `<li>${U.avatar(p, 'sm')}<span class="set-main static"><span class="set-title">${esc(S.playerName(p))}</span>
          <span class="set-sub">${esc(sub)}</span></span>
          <span class="row-gap">${l ? `
            ${EMAIL_RE.test(emailOf(p)) ? `<button class="btn btn-sm btn-ghost" data-mail="${p.id}" ${state.sending ? 'disabled' : ''} aria-label="Invia il link per email a ${esc(S.playerName(p))}">${icon('mail')}<span class="hide-xs">Email</span></button>` : ''}
            <button class="btn btn-sm btn-ghost" data-copy="${p.id}">${icon('link')}<span class="hide-xs">Copia</span></button>
            <button class="btn btn-sm btn-ghost" data-share="${p.id}">${icon('share')}<span class="hide-xs">Invia</span></button>
            <button class="icon-btn danger" data-revoke="${p.id}" aria-label="Revoca il link di ${esc(S.playerName(p))}">${icon('trash')}</button>`
            : `<button class="btn btn-sm btn-primary" data-create="${p.id}">${icon('plus')}Crea link</button>`}</span></li>`;
      }).join('')}</ul>
      ${ps.some(p => !linkOf(p.id)) ? `<button class="btn btn-ghost" data-create-all>${icon('plus')}Crea i link mancanti</button>` : ''}`;
  }

  // Crea i link mancanti della squadra, li porta online e poi chiede al server di inviare le email.
  async function sendMail(ids) {
    const team = S.sortedPlayers(GC.teamId);
    let created = false;
    team.filter(p => !linkOf(p.id)).forEach(p => { S.data.playerLinks.push({ id: p.id, playerId: p.id, token: newToken() }); created = true; });
    if (created) S.save();
    state.sending = true; GC.refresh();
    try {
      if (GC.sync.status() !== 'synced' && !(await GC.sync.flush())) throw new Error('Non riesco a salvare online i link: controlla la connessione e riprova.');
      state.mail = await GC.mail.sendLinks(ids);
      await GC.sync.refresh(); // porta qui la data di invio
      const n = state.mail.sent.length;
      U.toast(n ? `Email inviata a ${n} ${n === 1 ? 'giocatore' : 'giocatori'}` : 'Nessuna email inviata');
    } catch (e) {
      U.toast(e.message || 'Invio non riuscito');
    } finally {
      state.sending = false; GC.refresh();
    }
  }

  async function share(p) {
    const l = linkOf(p.id); if (!l) return;
    const url = linkUrl(l.token), text = msgText(p);
    if (navigator.share) { try { await navigator.share({ title: 'RPE-TQR', text, url }); } catch { /* condivisione annullata */ } return; }
    await copy(url);
  }
  async function copy(url) {
    try { await navigator.clipboard.writeText(url); U.toast('Link copiato'); }
    catch { window.prompt('Copia il link:', url); }
  }

  /* ---------- Modulo seduta ---------- */
  function sessionForm(view, s, isNew) {
    view.innerHTML = `<form id="session-form" class="profile-card edit-form" novalidate>
      <div class="section-head"><h2>${isNew ? 'Nuova seduta' : `${esc(s.kind)} del ${U.fmtDate(s.date)}`}</h2></div>
      <div class="form-grid">
        <div class="field"><label for="s_date">Data <span class="req">*</span></label><input type="date" id="s_date" name="date" value="${esc(s.date)}"></div>
        <div class="field"><label for="s_kind">Tipo</label><select id="s_kind" name="kind">${U.options(KINDS.map(k => [k, `${KIND_EMOJI[k]} ${k}`]), s.kind, null)}</select></div>
        <div class="field"><label for="s_min">Durata in minuti <span class="req">*</span></label><input type="number" inputmode="numeric" min="0" max="600" id="s_min" name="minutes" value="${esc(s.minutes)}"></div>
        <div class="field span-2"><label for="s_notes">Note</label><textarea id="s_notes" name="notes" rows="2" placeholder="Es. lavoro aerobico, partitella a campo ridotto">${esc(s.notes)}</textarea></div>
      </div>
      <p class="form-error" role="alert" hidden></p>
      <div class="edit-bar">
        ${isNew ? '' : `<button type="button" class="btn btn-danger-ghost" data-delete>${icon('trash')}<span class="hide-sm">Elimina seduta</span></button>`}
        <span class="grow"></span>
        <a class="btn btn-ghost" href="${isNew ? '#/wellness' : `#/wellness/session/${s.id}`}" data-discard>Annulla</a>
        <button type="submit" class="btn btn-primary">${icon('check')}${isNew ? 'Crea seduta' : 'Salva'}</button>
      </div></form>`;
    const form = view.querySelector('form'), E = form.elements, err = form.querySelector('.form-error');
    form.addEventListener('submit', e => {
      e.preventDefault();
      const o = { date: E.date.value, kind: E.kind.value, minutes: Number(E.minutes.value), notes: E.notes.value.trim(), teamId: GC.teamId };
      if (!o.date) { err.textContent = 'Inserisci la data.'; err.hidden = false; return; }
      if (!Number.isInteger(o.minutes) || o.minutes < 0 || o.minutes > 600) { err.textContent = 'La durata va da 0 a 600 minuti.'; err.hidden = false; return; }
      const saved = S.upsert('sessions', { ...s, ...o });
      U.toast(isNew ? 'Seduta creata' : 'Seduta salvata');
      GC.go(`#/wellness/session/${saved.id}`);
    });
    form.querySelector('[data-delete]')?.addEventListener('click', async () => {
      const n = S.data.wellness.filter(w => w.sessionId === s.id).length;
      if (!await U.confirm(`Eliminare la seduta del ${U.fmtDate(s.date)}?${n ? ` Verranno eliminati anche ${n} valori RPE-TQR.` : ''}`)) return;
      GC.drafts?.clearHash(); GC.go('#/wellness'); S.remove('sessions', s.id); U.toast('Seduta eliminata');
    });
  }

  /* ---------- Inserimento rapido ---------- */
  function picker(scale, p, s, onPick) {
    const list = scale === 'rpe' ? K().RPE : K().TQR;
    const cur = rowOf(s.id, p.id)?.[scale];
    const q = scale === 'rpe' ? `Quanto è stata faticosa la seduta per ${p.firstName}?` : `Quanto si sentiva recuperato ${p.firstName} prima della seduta?`;
    const { form, close } = U.openSheet({
      title: `${scale === 'rpe' ? 'RPE' : 'TQR'}: ${S.playerName(p)}`,
      body: `<p class="muted">${esc(q)}</p>
        <label class="check-row"><input type="checkbox" data-auto${state.auto ? ' checked' : ''}> <span>Dopo la scelta passa al giocatore successivo</span></label>
        <div class="scale-pick" role="listbox" aria-label="${scale === 'rpe' ? 'Scala RPE' : 'Scala TQR'}">${[...list].reverse().map(x => `<button type="button" role="option" aria-selected="${cur === x.v}" data-v="${x.v}" style="background:${x.bg};color:${x.ink}"><strong>${x.v}</strong><span>${esc(x.label)}</span></button>`).join('')}</div>
        ${cur != null ? '<button type="button" class="btn btn-ghost btn-sm" data-clear>Cancella il valore</button>' : ''}`
    });
    form.querySelector('[data-auto]').addEventListener('change', e => { state.auto = e.target.checked; });
    form.addEventListener('click', e => {
      const b = e.target.closest('[data-v], [data-clear]'); if (!b) return;
      close(); onPick(b.dataset.v == null ? null : Number(b.dataset.v));
    });
    setTimeout(() => form.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'center' }));
  }
  function save(s, p, patch) {
    const id = `${s.id}:${p.id}`, cur = rowOf(s.id, p.id) || { id, sessionId: s.id, playerId: p.id, source: 'coach' };
    S.upsert('wellness', { ...cur, ...patch, source: 'coach' });
  }

  function sessionView(view, s) {
    const ps = S.orderPlayers(S.sortedPlayers(GC.teamId));
    const rows = ps.map(p => ({ p, w: rowOf(s.id, p.id) }));
    const done = rows.filter(r => r.w && (r.w.rpe != null || r.w.tqr != null)).length;
    view.innerHTML = `
      <section class="profile-card session-head">
        <div><h2>${KIND_EMOJI[s.kind] || ''} ${esc(s.kind)} del ${U.fmtDate(s.date)}</h2>
          <p class="muted small">${s.minutes} minuti${s.notes ? `, ${esc(s.notes)}` : ''}. Compilati ${done} su ${ps.length}.</p></div>
        <a class="btn btn-sm btn-ghost" href="#/wellness/edit/${s.id}">${icon('edit')}<span class="hide-xs">Modifica</span></a>
      </section>
      <p class="muted small intro">Tocca TQR o RPE per scegliere il valore. I minuti servono solo se un giocatore ha fatto una durata diversa dalla seduta (es. entrato a partita in corso).</p>
      <ul class="wl-list">${rows.map(({ p, w }) => `<li class="wl-row" data-pid="${p.id}">
        ${U.avatar(p, 'sm')}
        <span class="wl-name"><strong>${esc(p.lastName)}</strong> ${esc(p.firstName)}${w?.source === 'player' ? ' <span class="badge badge-ok" title="Inserito dal giocatore con il link">📱 dal giocatore</span>' : ''}${S.activeInjury(p.id) ? ' <span class="badge badge-red">🩹</span>' : ''}</span>
        <button class="wl-pick" data-pick="tqr" aria-label="TQR di ${esc(S.playerName(p))}: ${w?.tqr ?? 'non inserito'}"><small>TQR</small>${K().chip('tqr', w?.tqr)}</button>
        <button class="wl-pick" data-pick="rpe" aria-label="RPE di ${esc(S.playerName(p))}: ${w?.rpe ?? 'non inserito'}"><small>RPE</small>${K().chip('rpe', w?.rpe)}</button>
        <span class="wl-meta"><label class="wl-min"><small>Min</small><input type="number" inputmode="numeric" min="0" max="600" placeholder="${s.minutes}" value="${w?.minutes ?? ''}" data-min data-no-draft aria-label="Minuti di ${esc(S.playerName(p))}"></label>
        <span class="wl-load" title="Carico: RPE × minuti">${w && loadOf(w, s) != null ? `${loadOf(w, s)} <small>UA</small>` : ''}</span></span>
      </li>`).join('')}</ul>`;
    const open = (pid, scale) => {
      const p = S.player(pid);
      picker(scale, p, s, v => {
        save(s, p, { [scale]: v });
        if (!state.auto || v == null) return;
        const i = ps.findIndex(x => x.id === pid), next = ps[i + 1];
        if (next) setTimeout(() => open(next.id, scale), 60);
        else U.toast(`${scale === 'rpe' ? 'RPE' : 'TQR'} inseriti per tutta la rosa`);
      });
    };
    view.addEventListener('click', e => { const b = e.target.closest('[data-pick]'); if (b) open(b.closest('[data-pid]').dataset.pid, b.dataset.pick); });
    view.addEventListener('change', e => {
      if (!e.target.matches('[data-min]')) return;
      const p = S.player(e.target.closest('[data-pid]').dataset.pid), v = e.target.value === '' ? null : Number(e.target.value);
      if (v != null && (!Number.isInteger(v) || v < 0 || v > 600)) { U.toast('I minuti vanno da 0 a 600'); e.target.value = rowOf(s.id, p.id)?.minutes ?? ''; return; }
      save(s, p, { minutes: v });
    });
  }

  GC.pages.wellness = {
    nav: 'wellness',
    back: ([sub, id] = []) => !sub ? '#/team' : sub === 'edit' ? `#/wellness/session/${id}` : '#/wellness',
    title: ([sub] = []) => ({ new: 'Nuova seduta', edit: 'Modifica seduta', session: 'Inserisci RPE-TQR' }[sub] || 'RPE-TQR'),
    actions: ([sub] = []) => !sub ? `<a class="btn btn-primary" href="#/wellness/new">${icon('plus')}<span class="hide-xs">Nuova seduta</span></a>`
      : sub === 'new' || sub === 'edit' ? `<button type="submit" form="session-form" class="btn btn-primary">${icon('check')}<span class="hide-xs">Salva</span></button>` : '',
    render(view, [sub, id] = []) {
      if (sub === 'new') return sessionForm(view, { date: U.today(), kind: 'Allenamento', minutes: 90 }, true);
      if (sub === 'edit' || sub === 'session') {
        const s = S.data.sessions.find(x => x.id === id);
        if (!s) { view.innerHTML = U.empty('Seduta non trovata', 'Potrebbe essere stata eliminata.', '<a class="btn btn-primary" href="#/wellness">Torna alle sedute</a>'); return; }
        return sub === 'edit' ? sessionForm(view, s, false) : sessionView(view, s);
      }
      const tabs = [['sessions', '📅 Sedute'], ['load', '📈 Carichi'], ['links', '📱 Link giocatori']];
      view.innerHTML = `<div class="segmented" role="tablist" aria-label="Sezione">${tabs.map(([k, l]) => `<button role="tab" aria-selected="${state.tab === k}" data-tab="${k}">${l}</button>`).join('')}</div>
        <div class="wellness-body">${{ sessions: sessionsTab, load: loadTab, links: linksTab }[state.tab]()}</div>`;
      view.addEventListener('click', async e => {
        const b = e.target.closest('button'); if (!b) return;
        const ds = b.dataset;
        if (ds.tab) { state.tab = ds.tab; return GC.refresh(); }
        if (ds.create) { S.upsert('playerLinks', { id: ds.create, playerId: ds.create, token: newToken() }); return U.toast('Link creato'); }
        if ('createAll' in ds) {
          S.sortedPlayers(GC.teamId).filter(p => !S.data.playerLinks.find(x => x.playerId === p.id))
            .forEach(p => S.data.playerLinks.push({ id: p.id, playerId: p.id, token: newToken() }));
          S.save(); return U.toast('Link creati');
        }
        if ('mailAll' in ds) {
          const ids = S.sortedPlayers(GC.teamId).filter(p => EMAIL_RE.test(emailOf(p))).map(p => p.id);
          if (!await U.confirm(`Inviare per email il link personale a ${ids.length} ${ids.length === 1 ? 'giocatore' : 'giocatori'}?`, 'Invia', 'primary')) return;
          return sendMail(ids);
        }
        if (ds.mail) {
          if (!await U.confirm(`Inviare il link per email a ${S.playerName(ds.mail)} (${emailOf(S.player(ds.mail))})?`, 'Invia', 'primary')) return;
          return sendMail([ds.mail]);
        }
        if (ds.copy) return copy(linkUrl(S.data.playerLinks.find(x => x.playerId === ds.copy).token));
        if (ds.share) return share(S.player(ds.share));
        if (ds.revoke) {
          if (!await U.confirm(`Revocare il link di ${S.playerName(ds.revoke)}? Il vecchio link smetterà di funzionare.`, 'Revoca')) return;
          S.remove('playerLinks', ds.revoke); U.toast('Link revocato');
        }
      });
      GC.chart.bindTips(view);
    },
    playerLoad, alerts
  };
})();
