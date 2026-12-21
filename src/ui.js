/* Utility condivise: formattazione, icone, fogli modali, campi di form dinamici. */
(function () {
  const GC = (window.GC = window.GC || {});
  GC.pages = GC.pages || {};

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
  const fmtDate = iso => { if (!iso) return ''; const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; };
  const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);
  const fmtNum = (v, dec = 1) => (v == null || v === '' || isNaN(v)) ? '–'
    : Number(v).toLocaleString('it-IT', { minimumFractionDigits: dec, maximumFractionDigits: dec });

  const P = {
    players: '<path d="M16 19v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 17.5V19"/><circle cx="10" cy="7.5" r="3.5"/><path d="M20 19v-1.5a3.5 3.5 0 0 0-2.5-3.35M15.5 4.2a3.5 3.5 0 0 1 0 6.6"/>',
    evaluations: '<circle cx="12" cy="13.5" r="7"/><path d="M12 13.5V10M10 3h4M18.5 6.5l1.5-1.5"/>',
    injuries: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M12 8v8M8 12h8"/>',
    report: '<path d="M4 20V4M4 20h16"/><path d="M8 16l3.5-4 3 2.5L19 8"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    up: '<path d="M6 15l6-6 6 6"/>',
    down: '<path d="M6 9l6 6 6-6"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    print: '<path d="M7 9V3h10v6M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2"/><rect x="7" y="14" width="10" height="7"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
    swap: '<path d="M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'
  };
  const icon = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${P[n] || ''}</svg>`;

  /* ---------- Toast ---------- */
  let toastTimer;
  function toast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg; el.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  /* ---------- Foglio modale (bottom sheet su mobile, dialog su desktop) ---------- */
  function openSheet({ title, body, submitLabel = 'Salva', onSubmit, onMount, danger, wide }) {
    const dlg = document.getElementById('sheet');
    dlg.classList.toggle('sheet-wide', !!wide);
    dlg.innerHTML = `
      <form class="sheet-form" novalidate>
        <header class="sheet-head">
          <h2>${esc(title)}</h2>
          <button type="button" class="icon-btn" data-close aria-label="Chiudi">${icon('close')}</button>
        </header>
        <div class="sheet-body">${body}</div>
        <p class="form-error" role="alert" hidden></p>
        <footer class="sheet-foot">
          ${danger ? `<button type="button" class="btn btn-danger-ghost" data-danger>${icon('trash')}<span class="hide-sm">${esc(danger.label)}</span></button>` : ''}
          <span class="grow"></span>
          <button type="button" class="btn btn-ghost" data-close>Annulla</button>
          ${onSubmit ? `<button type="submit" class="btn btn-primary">${esc(submitLabel)}</button>` : ''}
        </footer>
      </form>`;
    const form = dlg.querySelector('form');
    const close = () => dlg.close();
    dlg.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', close));
    dlg.onclick = e => { if (e.target === dlg) close(); };
    if (danger) dlg.querySelector('[data-danger]').addEventListener('click', async () => {
      if (await danger.onClick()) close();
    });
    form.addEventListener('submit', e => {
      e.preventDefault();
      const err = onSubmit(form);
      const box = form.querySelector('.form-error');
      if (typeof err === 'string') { box.textContent = err; box.hidden = false; return; }
      close();
    });
    onMount && onMount(form);
    dlg.showModal();
    const first = form.querySelector('.sheet-body input, .sheet-body select, .sheet-body textarea');
    if (first && window.matchMedia('(pointer: fine)').matches) first.focus();
    return { form, close };
  }

  function confirm(message, okLabel = 'Elimina') {
    return new Promise(resolve => {
      const dlg = document.getElementById('confirm');
      dlg.innerHTML = `<div class="sheet-form"><div class="sheet-body"><p class="confirm-msg">${esc(message)}</p></div>
        <footer class="sheet-foot"><span class="grow"></span>
        <button type="button" class="btn btn-ghost" data-v="0">Annulla</button>
        <button type="button" class="btn btn-danger" data-v="1">${esc(okLabel)}</button></footer></div>`;
      const done = v => { dlg.close(); resolve(v); };
      dlg.querySelectorAll('[data-v]').forEach(b => b.addEventListener('click', () => done(b.dataset.v === '1')));
      dlg.oncancel = () => resolve(false);
      dlg.showModal();
    });
  }

  /* ---------- Campi dinamici ---------- */
  function options(list, val, placeholder = 'Seleziona…') {
    return (placeholder === null ? '' : `<option value="">${placeholder}</option>`) +
      list.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}"${String(v) === String(val ?? '') ? ' selected' : ''}>${esc(l)}</option>`; }).join('');
  }

  function playerOptions(val, placeholder = 'Seleziona giocatore…', teamId = GC.teamId || 'all') {
    const S = GC.store;
    const teams = S.data.teams.filter(t => teamId === 'all' || t.id === teamId);
    return `<option value="">${placeholder}</option>` + teams.map(t => {
      const ps = S.sortedPlayers(t.id);
      if (!ps.length) return '';
      return `<optgroup label="${esc(t.name)}">` + ps.map(p =>
        `<option value="${p.id}"${p.id === val ? ' selected' : ''}>${esc(S.playerName(p))}${p.number != null && p.number !== '' ? ' (' + esc(p.number) + ')' : ''}</option>`).join('') + '</optgroup>';
    }).join('');
  }

  function fieldHTML(f, val) {
    const S = GC.store, id = 'f_' + f.key, nm = `name="${esc(f.key)}" id="${id}"`;
    const req = f.required ? ' <span class="req" aria-hidden="true">*</span>' : '';
    let input, wide = false;
    switch (f.type) {
      case 'photo': {
        const has = !!val;
        return `<div class="field span-2"><span class="field-label">${esc(f.label)}</span><div class="photo-edit">
          <span class="photo-preview" data-photo-preview>${has ? `<img src="${esc(val)}" alt="Foto attuale">` : icon('camera')}</span>
          <input type="hidden" name="${esc(f.key)}" value="${esc(val)}">
          <span class="row-gap"><label class="btn btn-ghost">${icon('camera')}${has ? 'Cambia foto' : 'Carica foto'}<input type="file" accept="image/*" data-photo-input hidden></label>
          <button type="button" class="btn btn-danger-ghost" data-photo-remove${has ? '' : ' hidden'}>${icon('trash')}Rimuovi</button></span>
          <small class="hint">L'immagine viene ritagliata al centro in formato quadrato e ridotta per occupare poco spazio.</small>
        </div></div>`;
      }
      case 'textarea': wide = true; input = `<textarea ${nm} rows="3">${esc(val)}</textarea>`; break;
      case 'number': input = `<input type="number" inputmode="decimal" step="any" ${nm} value="${esc(val)}">`; break;
      case 'date': input = `<input type="date" ${nm} value="${esc(val)}">`; break;
      case 'select': input = `<select ${nm}>${options(f.options || [], val)}</select>`; break;
      case 'checkbox': input = `<label class="switch"><input type="checkbox" ${nm}${val ? ' checked' : ''}><span>Sì</span></label>`; break;
      case 'team': input = `<select ${nm}>${options(S.data.teams.map(t => [t.id, t.name]), val, 'Seleziona squadra…')}</select>`; break;
      case 'player': input = `<select ${nm}>${playerOptions(val)}</select>`; break;
      case 'test': input = `<select ${nm}>${options(S.data.tests.map(t => [t.id, `${t.name} (${t.unit})`]), val, 'Seleziona test…')}</select>`; break;
      case 'roles': {
        wide = true;
        const sel = Array.isArray(val) ? val : [];
        const all = [...S.data.roles, ...sel.filter(r => !S.data.roles.includes(r))];
        return `<fieldset class="field span-2"><legend>${esc(f.label)}${req}</legend><div class="chip-select">` +
          all.map(r => `<label class="chip-opt"><input type="checkbox" name="roles" value="${esc(r)}"${sel.includes(r) ? ' checked' : ''}><span>${esc(r)}</span></label>`).join('') +
          `</div><small class="hint">Il primo ruolo selezionato nell'elenco è considerato principale.</small></fieldset>`;
      }
      default: input = `<input type="text" ${nm} value="${esc(val)}" autocomplete="off">`;
    }
    return `<div class="field${wide ? ' span-2' : ''}"><label for="${id}">${esc(f.label)}${req}</label>${input}</div>`;
  }

  const formHTML = (fields, obj = {}) => `<div class="form-grid">${fields.map(f => fieldHTML(f, obj[f.key])).join('')}</div>`;

  function readForm(form, fields) {
    const o = {};
    for (const f of fields) {
      if (f.type === 'roles') { o.roles = [...form.querySelectorAll('input[name="roles"]:checked')].map(i => i.value); continue; }
      const el = form.elements[f.key];
      if (!el) continue;
      if (f.type === 'checkbox') o[f.key] = el.checked;
      else if (f.type === 'number') o[f.key] = el.value === '' ? null : Number(el.value);
      else o[f.key] = el.value.trim();
    }
    return o;
  }

  function validate(o, fields) {
    const miss = fields.filter(f => f.required && (o[f.key] == null || o[f.key] === '' || (Array.isArray(o[f.key]) && !o[f.key].length)));
    return miss.length ? `Compila i campi obbligatori: ${miss.map(f => f.label).join(', ')}.` : null;
  }

  function download(filename, content, type) {
    const blob = new Blob([content], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // Badge obiettivo: forma + testo, mai solo colore.
  const STATUS = { good: ['✓', 'In obiettivo'], ok: ['–', 'Vicino'], bad: ['✕', 'Sotto obiettivo'] };
  const statusBadge = (st, short = false) => st ? `<span class="target target-${st}" title="${STATUS[st][1]}"><b aria-hidden="true">${STATUS[st][0]}</b>${short ? `<span class="sr-only">${STATUS[st][1]}</span>` : STATUS[st][1]}</span>` : '';

  /* ---------- Foto giocatore ---------- */
  // Ritaglio quadrato centrale, 320 px, JPEG: ~20–40 KB per foto in memoria locale.
  function resizePhoto(file, size = 320) {
    return new Promise((resolve, reject) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const s = Math.min(img.naturalWidth, img.naturalHeight);
        const c = document.createElement('canvas'); c.width = c.height = size;
        c.getContext('2d').drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, size, size);
        URL.revokeObjectURL(url); resolve(c.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Immagine non leggibile')); };
      img.src = url;
    });
  }
  document.addEventListener('change', async e => {
    const inp = e.target.closest?.('[data-photo-input]'); if (!inp || !inp.files[0]) return;
    const box = inp.closest('.photo-edit');
    try {
      const data = await resizePhoto(inp.files[0]);
      box.querySelector('input[type=hidden]').value = data;
      box.querySelector('[data-photo-preview]').innerHTML = `<img src="${data}" alt="Nuova foto">`;
      box.querySelector('[data-photo-remove]').hidden = false;
    } catch { toast('Formato immagine non supportato: usa JPG o PNG'); }
    inp.value = '';
  });
  document.addEventListener('click', e => {
    const b = e.target.closest?.('[data-photo-remove]'); if (!b) return;
    const box = b.closest('.photo-edit');
    box.querySelector('input[type=hidden]').value = '';
    box.querySelector('[data-photo-preview]').innerHTML = icon('camera');
    b.hidden = true;
  });

  // Foto con numero di maglia, oppure il solo numero se la foto manca o il campo è disattivato.
  function avatar(p, size = '') {
    const num = p.number != null && p.number !== '' ? esc(p.number) : '–';
    const on = GC.store.data.fields.players.find(f => f.key === 'photo')?.enabled;
    if (p.photo && on) return `<span class="avatar ${size}"><img src="${esc(p.photo)}" alt=""><span class="avatar-num">${num}</span></span>`;
    return `<span class="jersey ${size}">${num}</span>`;
  }

  const empty = (title, text, action = '') => `<div class="empty"><h2>${esc(title)}</h2><p>${esc(text)}</p>${action}</div>`;

  GC.ui = { avatar, statusBadge, esc, today, fmtDate, fmtNum, daysBetween, icon, toast, openSheet, confirm, options, playerOptions, fieldHTML, formHTML, readForm, validate, download, empty };
})();
