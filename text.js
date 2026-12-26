// Text boxes on or in the mosaic. No DOM: the caller passes the canvas context.
// A box is { text, font, color, size, angle, inside, x, y }: x and y are the centre (0..1 of the sheet),
// size is a percentage of the sheet's shorter side, angle is in degrees.

/** System fonts only, the page may not load any. Scripts a font lacks fall back to the device's own. */
export const FONTS = {
  sans: '700 # "Helvetica Neue", Arial, Roboto, sans-serif',
  serif: '700 # Georgia, "Times New Roman", "Noto Serif", serif',
  elegant: '400 # Didot, "Bodoni 72", "Bodoni MT", "Palatino Linotype", Palatino, serif',
  narrow: '700 # "Avenir Next Condensed", "Arial Narrow", "Roboto Condensed", sans-serif-condensed, sans-serif',
  poster: '900 # Impact, Haettenschweiler, "Arial Black", sans-serif',
  hand: '400 # "Bradley Hand", "Segoe Print", "Ink Free", "Comic Sans MS", casual, cursive',
  script: '400 # "Snell Roundhand", "Segoe Script", "Brush Script MT", cursive',
  type: '700 # "American Typewriter", "Courier New", monospace',
};
const LINE = 1.25, RTL = /^\P{L}*[\p{Script=Arabic}\p{Script=Hebrew}]/u;

/** Prepares ctx for the box and returns where it lies on a W x H sheet: centre, size, angle in radians. */
export function measureText(ctx, box, W, H) {
  const px = Math.max(1, box.size / 100 * Math.min(W, H)), lines = box.text.split('\n');
  ctx.font = (FONTS[box.font] ?? FONTS.sans).replace('#', `${px}px`);
  if ('lang' in ctx && globalThis.document) ctx.lang = document.documentElement.lang; // same glyphs on the export canvas, which is not in the page
  const w = Math.max(px / 2, ...lines.map(l => ctx.measureText(l).width));
  return { x: box.x * W, y: box.y * H, w: w + px * 0.3, h: lines.length * px * LINE, angle: box.angle * Math.PI / 180, px, lines };
}

/** Is the point inside the measured, possibly turned box? */
export function hitsText({ x, y, w, h, angle }, px, py) {
  const dx = px - x, dy = py - y, c = Math.cos(angle), s = Math.sin(angle);
  return Math.abs(dx * c + dy * s) <= w / 2 && Math.abs(dy * c - dx * s) <= h / 2;
}

/** Thin outline that stands out from the text colour, so it stays readable on colourful tiles. */
export function outlineFor(color) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 128 ? '#000000' : '#ffffff';
}

export function drawTexts(ctx, boxes, W, H) {
  for (const box of boxes) {
    ctx.save();
    const m = measureText(ctx, box, W, H), at = i => (i - (m.lines.length - 1) / 2) * m.px * LINE;
    ctx.translate(m.x, m.y); ctx.rotate(m.angle);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.lineWidth = m.px * 0.08; ctx.strokeStyle = outlineFor(box.color); ctx.fillStyle = box.color;
    for (const how of ['strokeText', 'fillText']) m.lines.forEach((l, i) => { ctx.direction = RTL.test(l) ? 'rtl' : 'ltr'; ctx[how](l, 0, at(i)); });
    ctx.restore();
  }
}
