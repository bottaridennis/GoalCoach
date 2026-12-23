/* Grafico a linea singola serie (andamento di un test nel tempo) con tooltip su hover/tap/focus. */
(function () {
  const GC = (window.GC = window.GC || {});
  const { esc, fmtDate, fmtNum } = GC.ui;

  function niceTicks(min, max, count = 4) {
    const span = max - min || Math.abs(max) || 1;
    const step0 = span / count, mag = Math.pow(10, Math.floor(Math.log10(step0)));
    const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= step0);
    const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step;
    const ticks = []; for (let v = lo; v <= hi + step / 2; v += step) ticks.push(+v.toFixed(10));
    return ticks;
  }

  function lineChart(points, test) {
    if (!points.length) return '';
    const narrow = window.innerWidth < 640;
    const W = narrow ? 340 : 560, H = narrow ? 190 : 200, L = 44, R = 16, T = 14, B = 28;
    const dec = test.decimals ?? 1;
    const xs = points.map(p => new Date(p.date).getTime());
    const vs = points.map(p => p.value);
    let vmin = Math.min(...vs), vmax = Math.max(...vs);
    if (vmin === vmax) { vmin -= Math.abs(vmin) * 0.1 || 1; vmax += Math.abs(vmax) * 0.1 || 1; }
    const ticks = niceTicks(vmin, vmax);
    const y0 = ticks[0], y1 = ticks[ticks.length - 1];
    const x0 = Math.min(...xs), x1 = Math.max(...xs);
    const sx = t => x1 === x0 ? (L + (W - R)) / 2 : L + (t - x0) / (x1 - x0) * (W - L - R);
    const sy = v => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
    const pts = points.map((p, i) => ({ ...p, x: sx(xs[i]), y: sy(p.value) }));

    const grid = ticks.map(t => `<line class="grid" x1="${L}" x2="${W - R}" y1="${sy(t)}" y2="${sy(t)}"/>
      <text class="tick" x="${L - 8}" y="${sy(t)}" text-anchor="end" dominant-baseline="middle">${fmtNum(t, Math.min(dec, 2))}</text>`).join('');
    const first = pts[0], last = pts[pts.length - 1];
    const xlab = `<text class="tick" x="${first.x}" y="${H - 6}" text-anchor="${pts.length > 1 ? 'start' : 'middle'}">${fmtDate(first.date)}</text>` +
      (pts.length > 1 ? `<text class="tick" x="${last.x}" y="${H - 6}" text-anchor="end">${fmtDate(last.date)}</text>` : '');
    const path = pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join('');
    const dots = pts.map(p => `<circle class="dot" cx="${p.x}" cy="${p.y}" r="4"/>`).join('');
    const hits = pts.map(p => `<circle class="hit" cx="${p.x}" cy="${p.y}" r="16" tabindex="0"
      data-tip="${esc(fmtDate(p.date))}: ${esc(fmtNum(p.value, dec))} ${esc(test.unit)}"
      aria-label="${esc(fmtDate(p.date))}, ${esc(fmtNum(p.value, dec))} ${esc(test.unit)}"/>`).join('');
    const lastLbl = `<text class="direct" x="${Math.min(last.x, W - R)}" y="${last.y < T + 16 ? last.y + 20 : last.y - 12}" text-anchor="end">${fmtNum(last.value, dec)} ${esc(test.unit)}</text>`;

    return `<div class="chart" data-chart>
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Andamento ${esc(test.name)}">
        ${grid}${xlab}<path class="line" d="${path}"/>${dots}${lastLbl}${hits}
      </svg><div class="chart-tip" hidden></div></div>`;
  }

  /* Radar: assi con scala 0..max, fino a 2 serie (colori validati per daltonismo). */
  const SERIES = ['#2A62B8', '#D4761E'];
  function radar(axes, series, { max = 10, fmt = v => fmtNum(v, 1) } = {}) {
    const n = axes.length; if (n < 3) return '<p class="muted">Servono almeno 3 voci per il radar.</p>';
    const narrow = window.innerWidth < 640;
    const W = narrow ? 340 : 460, H = narrow ? 300 : 400, cx = W / 2, cy = H / 2 + 4, R = narrow ? 92 : 130;
    const pt = (i, v) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n, r = R * Math.max(0, Math.min(1, v / max)); return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
    const rings = [0.25, 0.5, 0.75, 1].map(k => `<polygon class="r-ring" points="${axes.map((_, i) => pt(i, k * max).join(',')).join(' ')}"/>`).join('');
    const spokes = axes.map((_, i) => { const [x, y] = pt(i, max); return `<line class="r-spoke" x1="${cx}" y1="${cy}" x2="${x}" y2="${y}"/>`; }).join('');
    const scale = [0.5].map(k => `<text class="tick" x="${cx + 4}" y="${cy - R * k + 4}">${fmt(k * max)}</text>`).join('');
    const labels = axes.map((a, i) => {
      const [x, y] = pt(i, max * 1.13), dx = x - cx;
      const anchor = Math.abs(dx) < 8 ? 'middle' : dx > 0 ? 'start' : 'end';
      return `<text class="r-label" x="${x}" y="${y}" text-anchor="${anchor}" dominant-baseline="middle">${esc(a)}</text>`;
    }).join('');
    const shapes = series.map((s, k) => {
      const col = SERIES[k];
      const pts = s.values.map((v, i) => v == null ? null : pt(i, v));
      const poly = pts.map((p, i) => (p || pt(i, 0)).join(',')).join(' ');
      return `<g style="--c:${col}"><polygon class="r-area" points="${poly}"/>` +
        pts.map(p => p ? `<circle class="r-dot" cx="${p[0]}" cy="${p[1]}" r="4"/>` : '').join('') + '</g>';
    }).join('');
    const hits = series.map(s => s.values.map((v, i) => {
      if (v == null) return ''; const [x, y] = pt(i, v);
      return `<circle class="hit" cx="${x}" cy="${y}" r="12" tabindex="0" data-tip="${esc(s.name)}, ${esc(axes[i])}: ${esc(fmt(v))}" aria-label="${esc(s.name)}, ${esc(axes[i])}: ${esc(fmt(v))}"/>`;
    }).join('')).join('');
    const legend = series.length > 1 ? `<ul class="legend">${series.map((s, k) => `<li><span class="sw" style="background:${SERIES[k]}"></span>${esc(s.name)}</li>`).join('')}</ul>` : '';
    return `${legend}<div class="chart radar" data-chart><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Radar ${series.map(s => esc(s.name)).join(' e ')}">
      ${rings}${spokes}${scale}${shapes}${labels}${hits}</svg><div class="chart-tip" hidden></div></div>`;
  }

  /* Grafico a torta (ad anello) per la composizione di un totale.
   * Colori categorici validati per daltonismo anche tra prima e ultima fetta, che sull'anello si toccano.
   * Oltre 5 voci le prime 4 restano a colori e le altre confluiscono in "Altre" (grigio). Nome, valore e percentuale stanno nella legenda,
   * quindi l'identità non è mai affidata al solo colore. */
  const PIE = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac'];
  const PIE_OTHER = '#c3c9d4';
  // colors: colori fissi per voce (es. disponibili/infortunati), al posto della sequenza categorica.
  function pie(entries, { unit = '', unitOne = unit, total: totalLabel = 'totale', colors = null, keepOrder = false } = {}) {
    let e = entries.filter(([, v]) => v > 0);
    if (!keepOrder) e.sort((a, b) => b[1] - a[1]);
    if (e.length > PIE.length) {
      const keep = PIE.length - 1, tail = e.slice(keep);
      e = [...e.slice(0, keep), [`Altre (${tail.length})`, tail.reduce((a, [, v]) => a + v, 0), true, tail.map(([k, v]) => `${k} ${v}`).join(', ')]];
    }
    const sum = e.reduce((a, [, v]) => a + v, 0);
    const color = (i, other) => other ? PIE_OTHER : colors ? colors[e[i][0]] : PIE[i];
    const pct = v => fmtNum(v / sum * 100, 0) + '%';
    const lbl = v => `${v} ${v === 1 ? unitOne : unit}`.trim();
    const S = 220, C = S / 2, R = 104, r = 66;
    const pt = (a, rad) => [C + rad * Math.sin(a), C - rad * Math.cos(a)].map(n => n.toFixed(2)).join(' ');
    let a0 = 0;
    const slices = e.map(([k, v, other, detail], i) => {
      const a1 = a0 + v / sum * Math.PI * 2, big = a1 - a0 > Math.PI ? 1 : 0;
      // Una sola voce: anello intero (un arco da 360° non si disegna).
      const d = e.length === 1
        ? `M ${C} ${C - R} A ${R} ${R} 0 1 1 ${C - .01} ${C - R} Z M ${C} ${C - r} A ${r} ${r} 0 1 0 ${C + .01} ${C - r} Z`
        : `M ${pt(a0, R)} A ${R} ${R} 0 ${big} 1 ${pt(a1, R)} L ${pt(a1, r)} A ${r} ${r} 0 ${big} 0 ${pt(a0, r)} Z`;
      a0 = a1;
      return `<path class="hit pie-slice" d="${d}" style="fill:${color(i, other)}" fill-rule="evenodd" tabindex="0" data-tip="${esc(k)}: ${lbl(v)} (${pct(v)})${detail ? ` · ${esc(detail)}` : ''}"><title>${esc(k)}: ${lbl(v)} (${pct(v)})</title></path>`;
    }).join('');
    return `<div class="pie-wrap">
      <div class="chart pie" data-chart>
        <svg viewBox="0 0 ${S} ${S}" role="img" aria-label="Grafico a torta: ${e.map(([k, v]) => `${esc(k)} ${pct(v)}`).join(', ')}">
          ${slices}
          <text class="pie-total" x="${C}" y="${C + 4}" text-anchor="middle">${sum}</text>
          <text class="pie-total-label" x="${C}" y="${C + 24}" text-anchor="middle">${esc(totalLabel)}</text>
        </svg>
        <div class="chart-tip" hidden></div>
      </div>
      <ul class="pie-legend">${e.map(([k, v, other], i) => `<li><span class="sw" style="background:${color(i, other)}"></span><span class="pl-name">${esc(k)}${other ? `<small>${esc(e[i][3])}</small>` : ''}</span><span class="num">${v}</span><span class="pl-pct">${pct(v)}</span></li>`).join('')}</ul>
    </div>`;
  }

  /* Andamento mensile, una serie: conteggi interi per mese (es. nuovi infortuni da agosto a maggio).
   * Linea 2px, punti 8px, valore sull'ultimo mese e sul picco; tooltip su ogni mese. */
  // full: etichette mostrate per intero (es. date), una sì e una no sugli schermi stretti.
  function monthLine(labels, values, { unit = '', unitOne = unit, name = '', full = false } = {}) {
    const narrow = window.innerWidth < 640;
    const W = narrow ? 340 : 560, H = 200, L = 30, R = 14, T = 18, B = 28;
    const max = Math.max(2, ...values), ticks = niceTicks(0, max, Math.min(4, max)).filter(t => Number.isInteger(t));
    const y1 = ticks[ticks.length - 1];
    const sx = i => L + (labels.length === 1 ? 0.5 : i / (labels.length - 1)) * (W - L - R);
    const sy = v => T + (1 - v / y1) * (H - T - B);
    const lbl = v => `${v} ${v === 1 ? unitOne : unit}`.trim();
    const grid = ticks.map(t => `<line class="grid" x1="${L}" x2="${W - R}" y1="${sy(t)}" y2="${sy(t)}"/><text class="tick" x="${L - 8}" y="${sy(t)}" text-anchor="end" dominant-baseline="middle">${t}</text>`).join('');
    const xl = labels.map((m, i) => `<text class="tick" x="${sx(i)}" y="${H - 8}" text-anchor="middle">${full ? (narrow && i % 2 ? '' : esc(m)) : esc(narrow ? m.slice(0, 1) : m.slice(0, 3))}</text>`).join('');
    const known = values.map((v, i) => v == null ? null : [sx(i), sy(v), v, i]).filter(Boolean);
    const path = known.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('');
    const peak = known.reduce((a, p) => (p[2] > (a?.[2] ?? -1) ? p : a), null), last = known[known.length - 1];
    const direct = [...new Set([peak, last])].filter(p => p && p[2] > 0)
      .map(p => `<text class="direct" x="${p[0]}" y="${p[1] - 10}" text-anchor="middle">${p[2]}</text>`).join('');
    const dots = known.map(p => `<circle class="dot" cx="${p[0]}" cy="${p[1]}" r="4"/>`).join('');
    const hits = known.map(p => `<rect class="hit" x="${p[0] - (W - L - R) / labels.length / 2}" y="${T}" width="${(W - L - R) / labels.length}" height="${H - T - B}" tabindex="0"
      data-tip="${esc(labels[p[3]])}: ${esc(lbl(p[2]))}" aria-label="${esc(labels[p[3]])}: ${esc(lbl(p[2]))}"/>`).join('');
    return `<div class="chart" data-chart><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(name)}: ${labels.map((m, i) => `${m} ${values[i] ?? 'n.d.'}`).join(', ')}">
      ${grid}${xl}<path class="line" d="${path}"/>${dots}${direct}${hits}</svg><div class="chart-tip" hidden></div></div>`;
  }

  // Delegazione eventi tooltip: una sola volta per documento.
  function bindTips(root) {
    const show = el => {
      const wrap = el.closest('[data-chart]'), tip = wrap.querySelector('.chart-tip');
      const r = wrap.getBoundingClientRect(), c = el.getBoundingClientRect();
      tip.textContent = el.dataset.tip; tip.hidden = false;
      const x = c.left + c.width / 2 - r.left;
      tip.style.left = Math.max(60, Math.min(r.width - 60, x)) + 'px';
      tip.style.top = (c.top - r.top - 4) + 'px';
    };
    const hide = el => { const t = el.closest('[data-chart]')?.querySelector('.chart-tip'); if (t) t.hidden = true; };
    root.addEventListener('pointerover', e => { if (e.target.matches?.('.hit')) show(e.target); });
    root.addEventListener('pointerout', e => { if (e.target.matches?.('.hit')) hide(e.target); });
    root.addEventListener('focusin', e => { if (e.target.matches?.('.hit')) show(e.target); });
    root.addEventListener('focusout', e => { if (e.target.matches?.('.hit')) hide(e.target); });
  }

  GC.chart = { lineChart, radar, pie, bindTips, SERIES, monthLine };
})();
