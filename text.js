// Text boxes on or in the mosaic, and words and shapes to fill. The caller passes the canvas context.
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
const INK = 200; // font size for measuring and drawing. Larger text is scaled up from it: Firefox draws no font above 2000 px
const LINE = 1.25, RTL = /^\P{L}*[\p{Script=Arabic}\p{Script=Hebrew}]/u;

const setFont = (ctx, font, px) => {
  ctx.font = (FONTS[font] ?? FONTS.sans).replace('#', `${px}px`);
  if ('lang' in ctx && globalThis.document) ctx.lang = document.documentElement.lang; // same glyphs on the export canvas, which is not in the page
};

/** Prepares ctx for the box and returns where it lies on a W x H sheet: centre, size, angle in radians. */
export function measureText(ctx, box, W, H) {
  const px = Math.max(1, box.size / 100 * Math.min(W, H)), lines = box.text.split('\n');
  setFont(ctx, box.font, px);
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
    const m = measureText(ctx, box, W, H), at = i => (i - (m.lines.length - 1) / 2) * INK * LINE;
    ctx.translate(m.x, m.y); ctx.rotate(m.angle); ctx.scale(m.px / INK, m.px / INK); setFont(ctx, box.font, INK);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.lineWidth = INK * 0.08; ctx.strokeStyle = outlineFor(box.color); ctx.fillStyle = box.color;
    for (const how of ['strokeText', 'fillText']) m.lines.forEach((l, i) => { ctx.direction = RTL.test(l) ? 'rtl' : 'ltr'; ctx[how](l, 0, at(i)); });
    ctx.restore();
  }
}

// ---------- a word or shape that fills the sheet ----------
// { text, font, shape, mask }: shape is text, heart, star, circle or own. For own, mask is a canvas holding just the figure, the rest transparent.

const PAD = 0.06, GAP = 0.12; // margin as part of the shorter side, space between lines as part of the font size

/** Lines as [text, baseline] and the extent of their ink at font size INK. Capitals leave no room below, so lines are stacked by their ink. word: { text, font }. */
function inkOf(ctx, { text, font }) {
  ctx.save(); setFont(ctx, font, INK); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  let l = Infinity, r = -Infinity, h = -INK * GAP;
  const lines = text.split('\n').filter(s => s.trim()).map(line => {
    line = line.trim(); ctx.direction = RTL.test(line) ? 'rtl' : 'ltr';
    const m = ctx.measureText(line), y = h + INK * GAP + m.actualBoundingBoxAscent;
    l = Math.min(l, -m.actualBoundingBoxLeft); r = Math.max(r, m.actualBoundingBoxRight); h = y + m.actualBoundingBoxDescent;
    return [line, y];
  });
  ctx.restore();
  return { lines, l, w: Math.max(1, r - l), h: Math.max(1, h) };
}

/** Outlines as corners, scaled to a box of 0..1 in both directions, with width / height of that box. */
const SHAPES = Object.fromEntries(Object.entries({
  heart: [360, a => [16 * Math.sin(a) ** 3, 5 * Math.cos(2 * a) + 2 * Math.cos(3 * a) + Math.cos(4 * a) - 13 * Math.cos(a)]],
  star: [10, (a, i) => [Math.sin(a) * (i % 2 ? 0.45 : 1), -Math.cos(a) * (i % 2 ? 0.45 : 1)]],
  circle: [360, a => [Math.sin(a), -Math.cos(a)]],
}).map(([name, [n, at]]) => {
  const p = Array.from({ length: n }, (_, i) => at(i / n * 2 * Math.PI, i)), [x, y] = [0, 1].map(k => p.map(q => q[k])), [l, t] = [Math.min(...x), Math.min(...y)], w = Math.max(...x) - l, h = Math.max(...y) - t;
  return [name, { aspect: w / h, points: p.map(q => [(q[0] - l) / w, (q[1] - t) / h]) }];
}));

/** Is there nothing to fill yet? */
export const blankWord = ({ text, shape, mask }) => shape === 'own' ? !mask : !SHAPES[shape] && !text.trim();
/** Size of what is drawn, in units of its own. */
const extent = (ctx, word) => word.shape === 'own' ? { w: word.mask.width, h: word.mask.height } : SHAPES[word.shape] ? { w: SHAPES[word.shape].aspect, h: 1 } : inkOf(ctx, word);

/** Width / height of the sheet the word fills best. */
export function wordAspect(ctx, word) {
  if (blankWord(word)) return 4 / 3;
  const { w, h } = extent(ctx, word), fit = a => a * (1 - 2 * PAD) + 2 * PAD;
  return Math.min(8, Math.max(1 / 8, w > h ? fit(w / h) : 1 / fit(h / w)));
}

/** Fills the letters or the shape with the current fillStyle, as large as a W x H sheet allows. line: draws a line this wide along the edges instead. */
export function drawWord(ctx, word, W, H, line = 0) {
  if (blankWord(word)) return;
  const { lines, l, w, h } = extent(ctx, word), pad = 2 * PAD * Math.min(W, H), k = Math.min((W - pad) / w, (H - pad) / h);
  const at = [(W - w * k) / 2, (H - h * k) / 2, w * k, h * k];
  if (word.shape === 'own') { // ponytail: the outline has the pixels of its picture, so it gets soft on very large prints. Trace it into corners if that matters.
    const c = document.createElement('canvas'), dye = c.getContext('2d'); c.width = w; c.height = h;
    dye.drawImage(word.mask, 0, 0); dye.globalCompositeOperation = 'source-in'; dye.fillStyle = ctx.fillStyle; dye.fillRect(0, 0, w, h);
    const [x, y, ...size] = at; if (!line) return ctx.drawImage(c, ...at);
    for (let a = 0; a < 24; a++) ctx.drawImage(c, x + line / 2 * Math.cos(a * Math.PI / 12), y + line / 2 * Math.sin(a * Math.PI / 12), ...size); // the figure, thicker all around
    return;
  }
  ctx.save(); ctx.lineWidth = line; ctx.lineJoin = 'round'; ctx.strokeStyle = ctx.fillStyle;
  if (!lines) { ctx.beginPath(); for (const [x, y] of SHAPES[word.shape].points) ctx.lineTo(at[0] + x * at[2], at[1] + y * at[3]); ctx.closePath(); ctx[line ? 'stroke' : 'fill'](); return ctx.restore(); }
  ctx.translate(W / 2, H / 2); ctx.scale(k, k); ctx.lineWidth = line / k; setFont(ctx, word.font, INK); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  for (const [text, y] of lines) {
    ctx.direction = RTL.test(text) ? 'rtl' : 'ltr';
    ctx[line ? 'strokeText' : 'fillText'](text, -l - w / 2, y - h / 2);
  }
  ctx.restore();
}

/**
 * Finishes a word made of photos on a sheet of the colour back: covers everything but the letters with it, or for whole photos draws a
 * line around the letters. clear: erases around the letters instead of covering. In pieces, a second canvas of print size would take too much memory. view: the canvas shows the part of a W x H sheet that starts at x, y.
 */
export function finishWord(ctx, word, back, view = { W: ctx.canvas.width, H: ctx.canvas.height, x: 0, y: 0 }, clear = false) {
  const { width: W, height: H } = ctx.canvas, S = 2048, c = document.createElement('canvas'), piece = c.getContext('2d'), line = 0.004 * Math.max(view.W, view.H);
  for (let y = 0; y < H; y += S) for (let x = 0; x < W; x += S) {
    c.width = Math.min(S, W - x); c.height = Math.min(S, H - y); // also clears it
    piece.fillStyle = back; if (!word.whole) piece.fillRect(0, 0, c.width, c.height);
    piece.translate(-x - view.x, -y - view.y);
    if (word.whole) { drawWord(piece, word, view.W, view.H, 3 * line); piece.fillStyle = outlineFor(back); drawWord(piece, word, view.W, view.H, 2 * line); } // the rim in the colour of the sheet keeps the line visible on photos
    piece.globalCompositeOperation = 'destination-out'; drawWord(piece, word, view.W, view.H); // leaves the outer half of the line, so touching letters have none between them
    ctx.save(); if (clear && !word.whole) ctx.globalCompositeOperation = 'destination-out'; ctx.drawImage(c, x, y); ctx.restore();
  }
}
