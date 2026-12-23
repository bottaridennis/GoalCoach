/* "Scarica PDF": fotografa un elemento della pagina e lo impagina su fogli A4 verticali.
 * Le librerie si caricano solo al primo uso, così l'app resta leggera. Gli elementi con
 * [data-print-hide] (filtri, pulsanti, riquadri riassuntivi) restano fuori dal PDF. */
export async function downloadPDF(el: HTMLElement, filename: string) {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas-pro'), import('jspdf')]);
  document.body.classList.add('is-exporting');
  try {
    const canvas = await html2canvas(el, {
      scale: Math.min(2, window.devicePixelRatio || 1) * 1.25,
      backgroundColor: '#ffffff',
      // Larghezza fissa: il PDF ha la stessa impaginazione da telefono e da computer.
      windowWidth: 900,
      onclone: (doc: Document) => {
        doc.body.classList.add('is-exporting');
        // Fuori dal PDF: filtri e menu, tooltip, elenchi richiudibili (html2canvas non li disegna bene).
        doc.querySelectorAll('[data-print-hide], .chart-tip, .toolbar, .segmented, details').forEach(n => n.remove());
      },
    });
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const W = 210, H = 297, M = 10, w = W - 2 * M, pageH = H - 2 * M;
    const pxPerMm = canvas.width / w, slice = Math.floor(pageH * pxPerMm);
    // Pagine successive: si taglia la "fotografia" in strisce alte un foglio.
    for (let y = 0, page = 0; y < canvas.height; y += slice, page++) {
      const h = Math.min(slice, canvas.height - y);
      const part = document.createElement('canvas');
      part.width = canvas.width; part.height = h;
      part.getContext('2d')!.drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
      if (page) pdf.addPage();
      pdf.addImage(part.toDataURL('image/jpeg', 0.92), 'JPEG', M, M, w, h / pxPerMm);
    }
    pdf.save(filename);
  } finally {
    document.body.classList.remove('is-exporting');
  }
}

window.GC.pdf = { download: downloadPDF };
