/* Bozze dei moduli: il testo scritto e non salvato resta anche se si cambia schermata e si torna indietro.
 * Ogni modulo della pagina ha una bozza legata all'indirizzo (#/...) e alla sua posizione nella pagina.
 * La bozza si cancella quando il modulo viene salvato (submit) o annullato ([data-discard]).
 * Le bozze restano nella sessione del browser (sessionStorage): si chiudono con la scheda. */
(function () {
  const GC = window.GC;
  const KEY = 'monolith.drafts';
  const SKIP = 'input[type=search], input[type=file], input[type=password], [data-no-draft], [data-no-draft] *';
  let drafts = {};
  let toastedFor = '';
  try { drafts = JSON.parse(sessionStorage.getItem(KEY) || '{}'); } catch { drafts = {}; }
  const persist = () => { try { sessionStorage.setItem(KEY, JSON.stringify(drafts)); } catch { /* memoria piena: la bozza resta solo in pagina */ } };

  const view = () => document.getElementById('view');
  // I contenitori di una pagina: i suoi <form>, oppure la pagina intera se non ne ha.
  const containers = host => { const f = [...host.querySelectorAll('form')]; return f.length ? f : [host]; };
  // L'indirizzo è quello della pagina quando è stata disegnata: un evento che arriva mentre si cambia
  // pagina (es. il campo che perde il fuoco) resta legato alla pagina giusta.
  const keyOf = (host, box) => `${host.dataset.draftHash ?? location.hash}|${containers(host).indexOf(box)}`;
  const fieldKey = el => el.name ? `${el.name}${el.type === 'checkbox' || el.type === 'radio' ? '=' + el.value : ''}` : el.dataset.draftKey || '';
  const fields = box => [...box.querySelectorAll('input, select, textarea')].filter(el => !el.matches(SKIP) && fieldKey(el));

  function read(el) { return el.type === 'checkbox' || el.type === 'radio' ? el.checked : el.value; }
  function write(el, v) { if (el.type === 'checkbox' || el.type === 'radio') el.checked = !!v; else el.value = v; }

  // Il valore iniziale di ogni campo viene ricordato: la bozza contiene solo ciò che è cambiato.
  function snapshotInitial(box) { fields(box).forEach(el => { if (!('draftInitial' in el.dataset)) el.dataset.draftInitial = JSON.stringify(read(el)); }); }

  function save(box) {
    const host = box?.closest('.page'); if (!host?.dataset.draftHash) return;
    const changed = {};
    fields(box).forEach(el => { const v = read(el); if (JSON.stringify(v) !== el.dataset.draftInitial) changed[fieldKey(el)] = v; });
    const k = keyOf(host, box);
    if (Object.keys(changed).length) drafts[k] = changed; else delete drafts[k];
    persist();
  }

  function restore(host) {
    if (!host || GC.auth?.state !== 'in') return;
    host.dataset.draftHash = location.hash;
    let restored = false;
    containers(host).forEach(box => {
      snapshotInitial(box);
      const d = drafts[keyOf(host, box)]; if (!d) return;
      fields(box).forEach(el => {
        const k = fieldKey(el); if (!(k in d)) return;
        write(el, d[k]);
        // Solo i campi di testo avvisano la pagina (contatori, anteprime). Niente evento change:
        // molte pagine ridisegnano tutto su change, e il ripristino ripartirebbe all'infinito.
        if (el.tagName === 'TEXTAREA' || /^(text|number|email|tel|date)$/.test(el.type)) el.dispatchEvent(new Event('input', { bubbles: true }));
        restored = true;
      });
    });
    // Avviso solo arrivando sulla pagina, non a ogni aggiornamento.
    if (restored && toastedFor !== location.hash) GC.ui.toast('Ho ripristinato il testo che non avevi salvato');
    toastedFor = location.hash;
  }

  function clear(box) {
    const host = box?.closest('.page'); if (!host) return;
    delete drafts[keyOf(host, box)]; persist();
  }
  // Cancella tutte le bozze di un indirizzo (es. dopo un salvataggio che cambia pagina).
  function clearHash(hash = location.hash) {
    Object.keys(drafts).filter(k => k.startsWith(hash + '|')).forEach(k => delete drafts[k]); persist();
  }

  const boxOf = el => el.closest('form') || view()?.firstElementChild;
  document.addEventListener('input', e => { if (view()?.contains(e.target) && e.isTrusted && !e.target.matches(SKIP)) save(boxOf(e.target)); });
  document.addEventListener('change', e => { if (view()?.contains(e.target) && e.isTrusted && !e.target.matches(SKIP)) save(boxOf(e.target)); });
  // Salvataggio: capture, così la bozza sparisce prima che la pagina cambi.
  document.addEventListener('submit', e => { if (view()?.contains(e.target)) clear(e.target); }, true);
  document.addEventListener('click', e => {
    const b = e.target.closest?.('[data-discard]'); if (!b || !view()?.contains(b)) return;
    const box = boxOf(b); if (box) clear(box);
  }, true);

  GC.drafts = { restore, clear, clearHash, has: () => Object.keys(drafts).some(k => k.startsWith(location.hash + '|')) };
})();
