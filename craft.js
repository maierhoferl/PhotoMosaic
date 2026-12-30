// Building the finished mosaic by hand: the crafts, what they take, and pictures of the steps drawn from the mosaic itself.
// Used by the window behind "Build it yourself", the guide and page 2 of the building plan.
import { STYLES, paintStones } from './stones.js?v=a9b28b20';
import { planOf, planned } from './plan.js?v=a9b28b20';
import { t, rich, num } from './i18n.js?v=a9b28b20';

/**
 * name: its text. level: 0 very easy to 3 hard. speed: pieces (A4 sheets for photo) per hour, slow and quick. steps: their texts, the last is step_done.
 * ponytail: rough speeds. Cross-stitch and bricks rest on published reports, the others are guesses. Correct them once people tell how long it took.
 */
export const CRAFTS = {
  photo: { name: 'craft_photo', level: 0, speed: [4, 12], steps: ['print', 'cut', 'join'] },
  beads: { name: 'craft_beads', level: 1, speed: [400, 1000], steps: ['sort', 'peg', 'iron'] },
  bricks: { name: 'style_bricks', level: 1, speed: [330, 1000], steps: ['sort', 'press', 'plates'] },
  pool: { name: 'style_pool', level: 2, speed: [100, 250], steps: ['trace', 'glue', 'grout'] },
  stitch: { name: 'style_stitch', level: 1, speed: [100, 150], steps: ['chart', 'stitch', 'smooth'] },
  stones: { name: 'craft_stones', level: 3, speed: [40, 100], steps: ['shape', 'lay', 'grout'] },
};

/** The craft for a style of stones, or for photos without one. */
export const craftOf = style => !style ? 'photo' : Object.hasOwn(CRAFTS, style) ? style : 'stones';

export const stepsOf = craft => [...CRAFTS[craft].steps, 'done'].map(s => `step_${s}`);

export const levelOf = craft => t('craftLevels').split(',')[CRAFTS[craft].level].trim();

/** Hours for that many pieces, from quick to slow, in whole hours. */
export function hoursOf(craft, pieces) {
  const [slow, quick] = CRAFTS[craft].speed, a = Math.max(1, Math.round(pieces / quick));
  return [a, Math.max(a + 1, Math.round(pieces / slow))];
}

export const timeOf = (craft, pieces) => { const [a, b] = hoursOf(craft, pieces); return t('craftTime', { a: num.format(a), b: num.format(b) }); };

/** How many stones per row are easy to cut by hand, about 1 cm each, for a mosaic of that width in cm. 0: they are large enough as they are. */
export function fewerStones(style, cols, width) {
  if (!['pool', 'stones'].includes(craftOf(style)) || width / cols * STYLES[style].size >= 0.8) return 0;
  const n = Math.max(20, Math.round(width * STYLES[style].size)); return n < cols ? n : 0; // 20 is the fewest the setting offers
}

// ---------- pictures ----------

const W = 640, H = 480, SCALE = 1.5; // drawn larger, so small pieces stay clear
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); const ctx = c.getContext('2d'); ctx.imageSmoothingQuality = 'high'; return [c, ctx]; };
const outlineOf = (path, m, i, k) => { for (let p = m.start[i]; p < m.start[i + 1]; p += 2) path[p > m.start[i] ? 'lineTo' : 'moveTo'](m.points[p] * k, m.points[p + 1] * k); path.closePath(); };
function middleOf(m, i) {
  let x = 0, y = 0; const n = (m.start[i + 1] - m.start[i]) / 2;
  for (let p = m.start[i]; p < m.start[i + 1]; p += 2) { x += m.points[p] / n; y += m.points[p + 1] / n; }
  return [x, y];
}

/** What the pictures show: a photo mosaic as it looks (canvas), or stones as layStones() gives them. */
export const photoArt = look => ({ look, w: look.width, h: look.height });
export function stoneArt(m, dye, plan = planOf(m, dye)) {
  const k = Math.min(500 / m.w, 370 / m.h) * SCALE * 1.5, [look, a] = canvas(m.w * k, m.h * k), [sheet, b] = canvas(m.w * k, m.h * k), [some, c] = canvas(m.w * k, m.h * k), laid = new Path2D();
  paintStones(a, planned(m, plan), 1);
  b.fillStyle = '#fff'; b.fillRect(0, 0, sheet.width, sheet.height); b.textAlign = 'center'; b.textBaseline = 'middle'; b.strokeStyle = '#777';
  const px = Math.min(28, m.size * k * 0.5); b.font = `${px}px Helvetica, Arial, sans-serif`;
  plan.of.forEach((p, i) => {
    const [x, y] = middleOf(m, i), path = new Path2D(); outlineOf(path, m, i, k);
    b.fillStyle = `rgb(${plan.colours[p].rgb.map(v => Math.round(255 - 0.4 * (255 - v)))})`; b.fill(path); b.stroke(path);
    if (px > 5) { b.fillStyle = '#111'; b.fillText(p + 1, x * k, y * k); }
    if (y / m.h + 0.12 * x / m.w < 0.55) laid.addPath(path); // a good half is done
  });
  c.clip(laid); c.drawImage(look, 0, 0);
  return { look, sheet, some, w: m.w, h: m.h, colours: plan.colours, grout: STYLES[m.style].grout };
}

const shaded = (ctx, depth, draw) => { ctx.save(); ctx.shadowColor = 'rgb(60 40 10 / .4)'; ctx.shadowBlur = depth * 6; ctx.shadowOffsetY = depth * 3; draw(); ctx.restore(); };
const tool = (ctx, x, y, angle, draw) => { ctx.save(); ctx.translate(x, y); ctx.rotate(angle); shaded(ctx, 2, draw); ctx.restore(); };
const pill = (ctx, color, ...box) => { ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(...box); ctx.fill(); };

const iron = (ctx, x, y) => tool(ctx, x, y, -0.25, () => {
  for (const [color, a, b, c] of [['#c9d0d6', 105, 62, 80], ['#2f6fa8', 77, 45, 68]]) {
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(-a, 0); ctx.quadraticCurveTo(-a / 2, -b, c, -b * 0.92); ctx.lineTo(c, b * 0.92); ctx.quadraticCurveTo(-a / 2, b, -a, 0); ctx.fill();
  }
  pill(ctx, '#17324a', -26, -13, 98, 26, 13);
});
const float = (ctx, x, y) => tool(ctx, x, y, 0.5, () => { pill(ctx, '#3f8f86', -66, -12, 132, 24, 2); pill(ctx, '#23584f', -40, -8, 80, 16, 8); });
const glue = (ctx, x, y) => tool(ctx, x, y, -0.4, () => { pill(ctx, '#f2c230', -45, -13, 70, 26, 4); pill(ctx, '#fff', 26, -10, 20, 20, 2); });
const scissors = (ctx, x, y, angle) => tool(ctx, x, y, angle, () => {
  ctx.lineCap = 'round';
  for (const k of [-1, 1]) {
    ctx.strokeStyle = '#8d979e'; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(-76, 12 * k); ctx.lineTo(18, -5 * k); ctx.stroke();
    ctx.strokeStyle = '#c0392b'; ctx.lineWidth = 9; ctx.beginPath(); ctx.ellipse(46, -18 * k, 27, 14, -0.25 * k, 0, 7); ctx.stroke();
  }
});

/** Picture of step i (0 to 3, the last is the finished piece) on a table or a wall, W x H. */
export function drawStep(ctx, craft, i, art) {
  const k = Math.min(500 / art.w, 370 / art.h), w = art.w * k, h = art.h * k, x = (W - w) / 2, y = (H - h) / 2, right = x + w, low = y + h;
  const paper = (color, pad) => shaded(ctx, 2, () => { ctx.fillStyle = color; ctx.fillRect(x - pad, y - pad, w + 2 * pad, h + 2 * pad); });
  const put = (c, a = x, b = y) => ctx.drawImage(c, a, b, w, h);
  const pieces = n => { // loose ones along the lower edge, the same on every run
    let s = 7; const next = () => (s = s * 16807 % 2147483647) / 2147483647, part = STYLES[craft]?.part, q = 8;
    for (let j = 0; j < n; j++) tool(ctx, x + w * (0.08 + 0.84 * next()), low - 60 + 90 * next(), next() * 6, () => {
      ctx.fillStyle = `rgb(${art.colours[j % Math.min(6, art.colours.length)].rgb})`; ctx.beginPath();
      if (part === 'ring') { ctx.arc(0, 0, q * 0.75, 0, 7); ctx.moveTo(q * 0.3, 0); ctx.arc(0, 0, q * 0.3, 0, 7, true); ctx.fill(); }
      else { ctx.rect(-q, -q, 2 * q, part ? 2 * q : 1.6 * q); ctx.fill(); if (part) { ctx.shadowColor = 'transparent'; ctx.fillStyle = '#ffffff40'; ctx.beginPath(); ctx.arc(0, 0, q * 0.6, 0, 7); ctx.fill(); } }
    });
  };
  if (i === 3) { // framed on the wall
    ctx.fillStyle = '#e9e6df'; ctx.fillRect(0, 0, W, H);
    paper(craft === 'stitch' ? '#8a5a33' : craft === 'beads' ? '#f7f7f5' : '#2b2622', 20); ctx.fillStyle = '#fff'; ctx.fillRect(x - 9, y - 9, w + 18, h + 18);
    return put(art.look);
  }
  ctx.fillStyle = '#d9c6a5'; ctx.fillRect(0, 0, W, H); ctx.strokeStyle = '#cbb58f'; ctx.lineWidth = 1; ctx.beginPath();
  for (let v = 18; v < H; v += 60) { ctx.moveTo(0, v); ctx.lineTo(W, v); } ctx.stroke();

  if (craft === 'photo') { // four sheets stand for however many there are
    const L = art.look, sheet = (j, a, b, sw, sh, pad) => {
      shaded(ctx, 2, () => { ctx.fillStyle = '#fff'; ctx.fillRect(a - pad, b - pad, sw + 2 * pad, sh + 2 * pad); });
      ctx.drawImage(L, j % 2 * L.width / 2, (j >> 1) * L.height / 2, L.width / 2, L.height / 2, a, b, sw, sh);
      ctx.strokeStyle = '#111'; ctx.lineWidth = 1; ctx.beginPath();
      if (pad) { for (const u of [a, a + sw]) for (const v of [b - pad + 2, b + sh + 4]) { ctx.moveTo(u, v); ctx.lineTo(u, v + pad - 6); } for (const v of [b, b + sh]) for (const u of [a - pad + 2, a + sw + 4]) { ctx.moveTo(u, v); ctx.lineTo(u + pad - 6, v); } }
      ctx.stroke();
    };
    if (i === 0) for (let j = 0; j < 4; j++) sheet(j, W / 2 + (j % 2 ? 16 : -16 - w / 2), H / 2 + (j > 1 ? 16 : -16 - h / 2), w / 2, h / 2, 13);
    else if (i === 1) {
      sheet(0, x, y, w, h, 24); ctx.strokeStyle = '#c0392b'; ctx.lineWidth = 2; ctx.setLineDash([9, 7]); ctx.beginPath(); ctx.moveTo(x, y - 40); ctx.lineTo(x, low + 40); ctx.moveTo(x - 40, y); ctx.lineTo(right + 40, y); ctx.stroke(); ctx.setLineDash([]);
      scissors(ctx, x + 6, low - 30, Math.PI / 2);
    } else {
      for (let j = 0; j < 3; j++) sheet(j, x + j % 2 * w / 2, y + (j >> 1) * h / 2, w / 2, h / 2, 0);
      ctx.save(); ctx.translate(x + w / 2 + 20, y + h / 2 + 18); ctx.rotate(0.06); sheet(3, 0, 0, w / 2, h / 2, 0); ctx.restore(); glue(ctx, x + w * 0.4, low + 14);
    }
    return;
  }
  if (craft === 'stitch' && i) { // on fabric
    paper('#f3eee2', 28); ctx.fillStyle = '#d9d1bd';
    for (let u = x - 25; u < right + 25; u += 7) for (let v = y - 25; v < low + 25; v += 7) ctx.fillRect(u, v, 1.3, 1.3);
    if (i === 2) { put(art.look); ctx.fillStyle = '#ffffff73'; ctx.fillRect(x - 28, y - 28, w + 56, h + 56); return iron(ctx, W * 0.6, H * 0.55); }
    put(art.some); ctx.strokeStyle = `rgb(${art.colours[0].rgb})`; ctx.lineWidth = 3; ctx.beginPath();
    ctx.moveTo(x + w * 0.5, y + h * 0.49); ctx.bezierCurveTo(x + w * 0.5, y + h * 0.9, x + w * 0.7, y + h * 0.95, x + w * 0.78, y + h * 0.74); ctx.stroke();
    return tool(ctx, x + w * 0.78 + 24, y + h * 0.74 - 34, -0.95, () => { ctx.fillStyle = '#9aa3aa'; ctx.beginPath(); ctx.ellipse(0, 0, 44, 3.4, 0, 0, 7); ctx.fill(); });
  }
  if (craft === 'bricks' && i === 2) { // six baseplates move together
    for (let j = 0; j < 6; j++) {
      const c = j % 3, r = j > 2 ? 1 : 0, a = x + c * w / 3 + (c - 1) * 14, b = y + r * h / 2 + (r - 0.5) * 16, { width, height } = art.look;
      shaded(ctx, 2, () => ctx.fillRect(a, b, w / 3, h / 2)); ctx.drawImage(art.look, c * width / 3, r * height / 2, width / 3, height / 2, a, b, w / 3, h / 2);
    }
    return;
  }
  paper('#fff', 12); put(i === 2 ? art.look : art.sheet);
  if (i === 0) { if (craft !== 'stitch') pieces(30); if (craft === 'stones') scissors(ctx, right - 60, low - 70, 0.5); }
  else if (i === 1) { put(art.some); pieces(12); }
  else if (craft === 'beads') { ctx.fillStyle = 'rgb(247 238 214 / .62)'; ctx.fillRect(x - 30, y - 24, w + 60, h + 48); iron(ctx, W * 0.6, H * 0.55); }
  else { // half of the grout is wiped off
    ctx.save(); ctx.beginPath(); ctx.moveTo(x + w * 0.4, y); ctx.lineTo(right, y); ctx.lineTo(right, low); ctx.lineTo(x + w * 0.58, low); ctx.closePath(); ctx.clip();
    ctx.globalAlpha = 0.72; ctx.fillStyle = art.grout; ctx.fillRect(x, y, w, h); ctx.restore(); float(ctx, x + w * 0.5, y + h * 0.5);
  }
}

/** The same picture as a canvas for the page. */
export function stepPicture(craft, i, art) {
  const [big, a] = canvas(W * SCALE, H * SCALE), [c, b] = canvas(W, H);
  a.scale(SCALE, SCALE); drawStep(a, craft, i, art); b.drawImage(big, 0, 0, W, H); c.ariaHidden = 'true'; // the text below says the same
  return c;
}

// ---------- texts on the page ----------

export function el(tag, key, ...children) { // key: its text, kept in data-t so another language replaces it
  const e = document.createElement(tag); if (key) { e.dataset.t = key; rich(e, t(key)); } e.append(...children); return e;
}

/** Four dots, filled up to the level. The word next to them says the same. */
export function dots(craft) {
  const d = el('span'); d.className = 'dots'; d.ariaHidden = 'true';
  for (let i = 0; i < 4; i++) { const dot = el('i'); dot.className = i <= CRAFTS[craft].level ? 'on' : ''; d.append(dot); }
  return d;
}

/** The steps with their pictures, what it takes and a tip. */
export function howTo(craft, art) {
  const list = el('ol'), need = el('p', '', el('b', 'craftNeed'), ': ', el('span', `need_${craft}`)); list.className = 'steps';
  list.append(...stepsOf(craft).map((key, i) => el('li', '', stepPicture(craft, i, art), el('p', key))));
  return [need, list, el('p', `tip_${craft}`)];
}
