// Writes PDFs around one JPEG, which goes in unchanged. All lengths in points (1/72 inch).

const MM = 72 / 25.4, A4 = [210 * MM, 297 * MM];
const MARGIN = 10 * MM, OVERLAP = 10 * MM; // home printers leave about 5 mm blank, the crop marks need the rest
const STEP = A4.map(side => side - 2 * MARGIN - OVERLAP);
const f = v => +v.toFixed(3); // no exponents, PDF doesn't know them

/** One page exactly as large as the picture. */
export const onePage = (w, h) => [{ w, h, draw: `q ${f(w)} 0 0 ${f(h)} 0 0 cm /I Do Q` }];

/**
 * A4 sheets that show the picture in original size, upright or landscape, whichever takes fewer. content(seen, x, y) may draw something
 * else than the picture: seen is the part { x, y, w, h } on this sheet, measured from the upper left, and x, y the place of that corner on the page.
 */
export function a4Sheets(w, h, content = (_, x, y) => `${f(w)} 0 0 ${f(h)} ${f(x)} ${f(y - h)} cm /I Do`) {
  const plan = ([pw, ph], [sx, sy]) => {
    const count = (len, step) => Math.max(1, Math.ceil((len - OVERLAP) / step - 1e-6));
    return { pw, ph, sx, sy, cols: count(w, sx), rows: count(h, sy) };
  };
  const [up, flat] = [plan(A4, STEP), plan(A4.toReversed(), STEP.toReversed())];
  const { pw, ph, sx, sy, cols, rows } = flat.cols * flat.rows < up.cols * up.rows ? flat : up, sheets = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const top = ph - MARGIN, left = w - c * sx, below = h - r * sy; // what is left of the picture from here on
    const seenW = Math.min(left, sx + OVERLAP), seenH = Math.min(below, sy + OVERLAP);
    // Marks show where the picture starts, and where the next sheet starts or the picture ends.
    const xs = [MARGIN, MARGIN + (c < cols - 1 ? sx : left)], ys = [top, top - (r < rows - 1 ? sy : below)];
    const a = 4 * MM, b = 9 * MM, line = (...p) => `${p.slice(0, 2).map(f).join(' ')} m ${p.slice(2).map(f).join(' ')} l`;
    const right = MARGIN + seenW, bottom = top - seenH;
    const marks = [
      ...xs.flatMap(x => [line(x, ph - a, x, ph - b), line(x, bottom - MARGIN + a, x, bottom - MARGIN + b)]),
      ...ys.flatMap(y => [line(a, y, b, y), line(right + MARGIN - a, y, right + MARGIN - b, y)]),
    ];
    sheets.push({ w: pw, h: ph, draw: [
      `q ${f(MARGIN)} ${f(bottom)} ${f(seenW)} ${f(seenH)} re W n`,
      `${content({ x: c * sx, y: r * sy, w: seenW, h: seenH }, MARGIN - c * sx, top + r * sy)} Q`,
      `0.5 w ${marks.join(' ')} S`,
      `BT /F 8 Tf ${f(MARGIN + 6 * MM)} ${f(ph - 8 * MM)} Td (${r + 1}/${rows} - ${c + 1}/${cols}) Tj ET`, // row, column
    ].join('\n') });
  }
  return sheets;
}

/** jpeg: Blob of W x H pixels. pages: from onePage or a4Sheets. */
export function buildPdf(jpeg, W, H, pages) {
  const parts = ['%PDF-1.4\n'], offsets = []; let pos = parts[0].length; // all text is ASCII: length = bytes
  const add = (...bits) => { for (const b of bits) { parts.push(b); pos += b.size ?? b.length; } };
  const object = (...bits) => { offsets.push(pos); add(`${offsets.length} 0 obj\n`, ...bits, '\nendobj\n'); };
  object('<< /Type /Catalog /Pages 2 0 R >>');
  object(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${5 + 2 * i} 0 R`).join(' ')}] >>`);
  object(`<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.size} >>\nstream\n`, jpeg, '\nendstream');
  object('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  pages.forEach(({ w, h, draw }, i) => {
    object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f(w)} ${f(h)}] /Resources << /XObject << /I 3 0 R >> /Font << /F 4 0 R >> >> /Contents ${6 + 2 * i} 0 R >>`);
    object(`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
  });
  const xref = pos, size = offsets.length + 1;
  add(`xref\n0 ${size}\n0000000000 65535 f \n`, ...offsets.map(o => `${String(o).padStart(10, '0')} 00000 n \n`),
    `trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}
