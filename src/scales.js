/* Scale di Borg (RPE CR-10) e TQR (Total Quality Recovery, 6–20), con i colori delle schede cartacee.
 * Il testo sopra ogni colore è scuro o bianco, quello che si legge meglio. */
(function () {
  const GC = window.GC;
  const RPE = [
    [0, 'Nessuna fatica', '#CDDCF5'], [1, 'Estremamente leggero', '#A8C8EE'], [2, 'Molto leggero', '#B9DFA5'],
    [3, 'Leggero', '#8CCB6E'], [4, 'Leggermente impegnativo', '#FFF2A8'], [5, 'Impegnativo', '#FFE066'],
    [6, 'Abbastanza difficile', '#F9C6D3'], [7, 'Difficile', '#F4A2B8'], [8, 'Molto duro', '#EE6B6B'],
    [9, 'Estremamente duro', '#D93636', '#fff'], [10, 'Sforzo massimale', '#C00000', '#fff']
  ].map(([v, label, bg, ink = '#14213D']) => ({ v, label, bg, ink }));

  const TQR_GROUPS = [
    [6, 8, 'Recupero pessimo', '#E05252'], [9, 10, 'Recupero molto scarso', '#F08A4B'], [11, 12, 'Recupero scarso', '#F6B26B'],
    [13, 14, 'Recupero sufficiente', '#FFE066'], [15, 16, 'Buon recupero', '#B6DB8F'], [17, 18, 'Recupero molto buono', '#6FBF5A'],
    [19, 20, 'Recupero massimo', '#9CC9F0']
  ];
  const TQR = [];
  for (let v = 6; v <= 20; v++) {
    const g = TQR_GROUPS.find(([a, b]) => v >= a && v <= b);
    TQR.push({ v, label: g[2], bg: g[3], ink: '#14213D' });
  }

  const rpe = v => RPE.find(x => x.v === Number(v));
  const tqr = v => TQR.find(x => x.v === Number(v));
  // Pastiglia colorata con il valore (e la descrizione, se richiesta).
  const chip = (s, v, withLabel = false) => {
    const x = s === 'rpe' ? rpe(v) : tqr(v);
    if (!x) return '<span class="scale-chip is-empty">–</span>';
    return `<span class="scale-chip" style="background:${x.bg};color:${x.ink}">${x.v}${withLabel ? `<small>${GC.ui.esc(x.label)}</small>` : ''}</span>`;
  };

  GC.scales = { RPE, TQR, rpe, tqr, chip };
})();
