// Moving pictures for the guide. They run the real mosaic code on the eye from the empty sheet and on drawn stand-in photos.
// The guide shows one kind of mosaic at a time, the same three as the start screen: photo, stone, word (data-kind).
import { SUB, FEAT, boxMeans, layoutBlocks, splitBlocks, shrinkMeans, blockFeatures, matchTiles, meanRGB, pinnedBlocks, coverCrop, cellRect, paintPhoto, trace, wordBlocks } from './core.js?v=3f098514';
import { eyeColor } from './eye.js?v=3f098514';
import { layStones, paintStones } from './stones.js?v=3f098514';
import { fitPhotos } from './fit.js?v=3f098514';
import { drawTexts, drawWord, finishWord } from './text.js?v=3f098514';
import { t, iso, num, pct } from './i18n.js?v=3f098514';

const guide = document.getElementById('guide'), film = document.getElementById('film');
const still = matchMedia('(prefers-reduced-motion: reduce)');
const GOLD = '#e9b52f', DARK = '#15171f', rgbOf = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const kind = () => guide.dataset.kind;
const PHOTO = 64, LOOK = { bright: 0.85, colour: 0.4, tilt: 0 };
const clamp = v => Math.min(1, Math.max(0, v)), ease = v => v * v * (3 - 2 * v), mix = (a, b, v) => a + (b - a) * v;
const chance = n => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); }; // same picture on every run

function canvas(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return c;
}

// ---------- pictures ----------

const PALETTES = [ // sky, ground, subject
  ['#8ec5e8', '#3f7d4a', '#f6e4b2'], ['#f2b84b', '#7a3b2a', '#fff0c4'], ['#16245c', '#0d1230', '#e9b52f'], ['#f4efe4', '#cfd8e0', '#b23e28'],
  ['#1c929c', '#0f4a5c', '#f1f6f4'], ['#d9694a', '#4a1f3a', '#ffd98a'], ['#dfe9ef', '#8fa3b0', '#22304a'], ['#24262e', '#101218', '#c9d2e0'],
];
const MOTIFS = [
  (c, s) => { disc(c, 44, 20, 8, s); c.beginPath(); c.moveTo(0, 64); c.lineTo(0, 46); c.lineTo(20, 24); c.lineTo(36, 44); c.lineTo(46, 34); c.lineTo(64, 50); c.lineTo(64, 64); c.fill(); }, // mountains
  (c, s) => { c.fillRect(0, 40, 64, 24); disc(c, 32, 40, 13, s); c.fillRect(0, 44, 64, 3); c.fillRect(0, 51, 64, 13); }, // sun over the sea
  (c, s) => { disc(c, 32, 78, 28, c.fillStyle); disc(c, 32, 27, 15, c.fillStyle); disc(c, 32, 31, 12, s); }, // portrait
  (c, s) => { const g = c.fillStyle; c.fillRect(30, 34, 4, 30); for (let i = 0; i < 6; i++) disc(c, 32 + 12 * Math.cos(i * 1.047), 28 + 12 * Math.sin(i * 1.047), 8, s); disc(c, 32, 28, 7, g); }, // flower
  (c, s) => { for (const [x, y, w] of [[4, 26, 16], [22, 14, 18], [42, 32, 18]]) { const g = c.fillStyle; c.fillRect(x, y, w, 64); c.fillStyle = s; for (let i = y + 5; i < 60; i += 9) c.fillRect(x + 4, i, w - 8, 3); c.fillStyle = g; } }, // houses
];
function disc(c, x, y, r, fill) { const old = c.fillStyle; c.fillStyle = fill; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.fillStyle = old; }

let eye, large, photos, photoFeat, means; // large: for stones, their outlines need more pixels

function drawEye(w, h) {
  const c = canvas(w, h), ctx = c.getContext('2d', { willReadFrequently: true }), image = ctx.createImageData(w, h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) image.data.set([...eyeColor(x / w * 2 - 1, (y - h / 2) / w * 2, 0.75, [0, 0], 1), 255], i);
  ctx.putImageData(image, 0, 0);
  return c;
}

const TEXT = { text: 'LOVE', font: 'poster', color: '#ffffff', size: 46, angle: 0, x: 0.5, y: 0.5 };
/** Pixels of a picture, with the text on it if there is one. */
function pixels(picture, text) {
  const { width: w, height: h } = picture, c = canvas(w, h), ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(picture, 0, 0); if (text) drawTexts(ctx, [TEXT], w, h);
  return ctx.getImageData(0, 0, w, h).data;
}

function draw() { // once, when the guide is first opened
  eye = drawEye(320, 240); large = drawEye(480, 360);
  photos = PALETTES.flatMap(([sky, ground, subject]) => MOTIFS.map(motif => {
    const p = canvas(PHOTO, PHOTO), c = p.getContext('2d', { willReadFrequently: true });
    c.fillStyle = sky; c.fillRect(0, 0, PHOTO, PHOTO); c.fillStyle = ground; motif(c, subject);
    return p;
  }));
  const full = { x: 0, y: 0, w: PHOTO, h: PHOTO };
  photoFeat = new Float32Array(photos.length * FEAT);
  photos.forEach((p, i) => photoFeat.set(boxMeans(p.getContext('2d').getImageData(0, 0, PHOTO, PHOTO).data, PHOTO, PHOTO, full, SUB, SUB), i * FEAT));
  means = photos.map((_, i) => meanRGB(photoFeat, i));
}

const jobs = new Map();
function mosaic({ cols = 20, sizes = [], share = 0, seed = 1, pins = [], gap = null, area = 0, text = false } = {}) { // the same steps as match() in app.js
  const key = JSON.stringify([cols, sizes, share, seed, pins, gap, area, text]);
  if (jobs.has(key)) return jobs.get(key);
  const rows = Math.round(cols * 0.75), div = area ? 4 : 1, fine = boxMeans(pixels(eye, text), 320, 240, { x: 0, y: 0, w: 320, h: 240 }, cols * SUB * div, rows * SUB * div), grid = shrinkMeans(fine, cols * SUB * div, rows * SUB * div, div);
  const blocks = splitBlocks(layoutBlocks(grid, cols, rows, sizes, share, 1, pinnedBlocks(pins, cols, rows)), cols, rows, [{ x: 0.5, y: 0.5, rx: area * 0.75, ry: area }], div), cellFeat = blockFeatures(fine, cols, blocks, SUB * div);
  const assign = matchTiles(cellFeat, photoFeat, cols * div, rows * div, blocks.map(b => b.map(v => v * div)), seed, null, { gap, unit: div }), cells = photos.map(() => []);
  assign.forEach((p, i) => cells[p].push(i));
  const job = { g: { cols, rows, aspect: 1, blocks }, seed, means, cellFeat, cells, assign, want: grid };
  if (jobs.size > 150) jobs.clear();
  jobs.set(key, job);
  return job;
}

function paint(ctx, job, look = {}) {
  const { width: W, height: H } = ctx.canvas;
  photos.forEach((p, i) => paintPhoto(ctx, job, i, p, PHOTO, PHOTO, W, H, { ...LOOK, ...look }));
  ctx.globalCompositeOperation = 'source-over';
  trace(ctx, job.g, job.want, look.through);
}

function painted(job, W, H) { const c = canvas(W, H); paint(c.getContext('2d'), job); return c; }

const wordOf = (shape = 'text') => ({ text: 'LO\nVE', font: 'poster', shape, mask: shape === 'own' ? cat ??= drawCat() : null });
let cat;
function drawCat() { // an outline of one's own
  const c = canvas(300, 320), ctx = c.getContext('2d');
  ctx.fillStyle = '#1b1b1b'; ctx.beginPath(); ctx.ellipse(140, 235, 92, 85, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(140, 108, 68, 0, 7); ctx.fill();
  for (const k of [-1, 1]) { ctx.beginPath(); ctx.moveTo(140 + k * 66, 100); ctx.lineTo(140 + k * 62, 8); ctx.lineTo(140 + k * 8, 50); ctx.fill(); }
  ctx.strokeStyle = '#1b1b1b'; ctx.lineWidth = 28; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(190, 300); ctx.bezierCurveTo(300, 310, 290, 220, 262, 170); ctx.stroke();
  return c;
}

/** Stones of the eye, or of a word or shape. The same steps as matchStones() in app.js. */
function stones({ style = 'roman', count = 44, joint = 0.12, area = 0, text = false, word = null } = {}) {
  const key = JSON.stringify(['stones', style, count, joint, area, text, word]);
  if (jobs.has(key)) return jobs.get(key);
  const { width: w, height: h } = large; let picture = large;
  if (word) { picture = canvas(w, h); fillWord(picture.getContext('2d'), wordOf(word)); }
  const rgb = boxMeans(pixels(picture, text), w, h, { x: 0, y: 0, w, h }, w, h);
  const laid = layStones({ rgb, w, h, style, count, joint, areas: area ? [{ x: 0.5, y: 0.5, rx: area * 0.75, ry: area }] : [], div: area ? 4 : 1, plain: word ? [rgbOf(DARK), rgbOf(GOLD)] : null });
  jobs.set(key, laid);
  return laid;
}

function fillWord(ctx, word) {
  const { width: W, height: H } = ctx.canvas;
  ctx.fillStyle = DARK; ctx.fillRect(0, 0, W, H); ctx.fillStyle = GOLD; drawWord(ctx, word, W, H);
}

/** Photos in a word or shape. The same steps as match() in app.js. */
function wordJob(shape, whole) {
  const key = JSON.stringify(['word', shape, whole]);
  if (jobs.has(key)) return jobs.get(key);
  const cols = 24, rows = 18, c = canvas(cols * 8, rows * 8), ctx = c.getContext('2d', { willReadFrequently: true }), { width: w, height: h } = c;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#fff'; drawWord(ctx, wordOf(shape), w, h);
  const px = ctx.getImageData(0, 0, w, h).data, cover = boxMeans(px, w, h, { x: 0, y: 0, w, h }, cols, rows).filter((_, i) => i % 3 === 0).map(v => v / 255);
  const blocks = whole ? fitPhotos(Float32Array.from({ length: w * h }, (_, i) => px[i * 4] / 255), w, h, 8, 8).map(([x, y, a]) => [x / 8 - 0.5, y / 8 - 0.5, 1, a]) : wordBlocks(cover, cols, rows, false, [], 0), gold = rgbOf(GOLD), cellFeat = Float32Array.from({ length: blocks.length * FEAT }, (_, i) => gold[i % 3]);
  const assign = matchTiles(cellFeat, photoFeat, cols, rows, blocks.map(([x, y, s]) => whole ? [Math.min(cols - 1, Math.max(0, Math.round(x))), Math.min(rows - 1, Math.max(0, Math.round(y))), 1] : [x, y, s]), 1), cells = photos.map(() => []);
  assign.forEach((p, i) => cells[p].push(i));
  const job = { g: { cols, rows, aspect: 1, blocks, fit: whole }, seed: 1, means, cellFeat, cells, assign };
  jobs.set(key, job);
  return job;
}

function paintWord(ctx, { shape = 'text', whole = false, tint = 0 } = {}) {
  const { width: W, height: H } = ctx.canvas, job = wordJob(shape, whole);
  ctx.fillStyle = DARK; ctx.fillRect(0, 0, W, H);
  photos.forEach((p, i) => paintPhoto(ctx, job, i, p, PHOTO, PHOTO, W, H, { bright: tint, colour: tint, tilt: 0 }));
  ctx.globalCompositeOperation = 'source-over';
  finishWord(ctx, { ...wordOf(shape), whole }, DARK);
}

const done = {};
/** The finished mosaic of the kind shown. */
function finished() {
  if (done[kind()]) return done[kind()];
  const c = done[kind()] = canvas(1440, 1080), ctx = c.getContext('2d');
  if (kind() === 'photo') paint(ctx, mosaic({ cols: 24 })); else if (kind() === 'stone') paintStones(ctx, stones(), 0.75); else paintWord(ctx, { tint: 0.3 });
  return c;
}
/** A tile of the finished mosaic as [x, y, w, h] in fractions, and its photo. */
function oneTile() {
  const job = kind() === 'word' ? wordJob('text', false) : mosaic({ cols: 24 }), { cols, rows, blocks } = job.g;
  const i = blocks.findIndex(([x, y]) => kind() === 'word' ? x > cols * 0.36 && y > rows * 0.25 : x === 8 && y === 6), [x, y, s] = blocks[i];
  return { at: [x / cols, y / rows, s / cols, s / rows], photo: photos[job.assign[i]] };
}

// ---------- motion ----------

const running = new Map(); // canvas or demo -> animation frame

function stop(key) { cancelAnimationFrame(running.get(key)); running.delete(key); }

function play(key, ms, step, done) { // step gets 0..1; with reduced motion only the last picture
  stop(key);
  if (still.matches) { step(1); return done?.(); }
  let from;
  const tick = now => {
    from ??= now;
    const p = clamp((now - from) / ms);
    running.set(key, requestAnimationFrame(tick)); step(p);
    if (p === 1) { stop(key); done?.(); }
  };
  running.set(key, requestAnimationFrame(tick));
}

// ---------- how a mosaic is made ----------

const opens = (ctx, p, W, H) => { // the eye opens
  const open = H * ease(p);
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.beginPath(); ctx.ellipse(W / 2, H / 2, W * 0.8, open * 0.85, 0, 0, 7); ctx.clip();
  ctx.drawImage(eye, 0, 0, W, H); ctx.restore();
};
const toFile = (ctx, p, W, H) => { // the picture becomes a file
  const q = ease(clamp(p * 1.4)), w = mix(W, W * 0.56, q), h = w * 0.75, x = (W - w) / 2, y = mix(0, H * 0.2, q), m = W * 0.05 * q, foot = H * 0.17 * q, fold = W * 0.09 * q;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#fff'; ctx.beginPath();
  for (const at of [[x - m, y - m - fold], [x + w + m - fold, y - m - fold], [x + w + m, y - m], [x + w + m, y + h + foot], [x - m, y + h + foot]]) ctx.lineTo(...at);
  ctx.fill();
  ctx.fillStyle = '#8d9ddb'; ctx.beginPath(); ctx.moveTo(x + w + m - fold, y - m - fold); ctx.lineTo(x + w + m, y - m); ctx.lineTo(x + w + m - fold, y - m); ctx.fill();
  ctx.drawImage(finished(), x, y, w, h);
  ctx.globalAlpha = clamp(p * 3 - 2); label(ctx, 'JPEG', W / 2, y + h + foot / 2, H * 0.09, '#16245c'); ctx.globalAlpha = 1;
};

/** Pictures one after the other, each wiped over the last from left to right. */
function wipe(ctx, p, paints) {
  const { width: W, height: H } = ctx.canvas, n = paints.length - 1, i = Math.min(n - 1, Math.floor(p * n)), q = ease(clamp((p * n - i) * 1.5));
  for (const [k, part] of [[i, 1], [i + 1, q]]) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W * part, H); ctx.clip(); ctx.drawImage(once(ctx, paints[k]), 0, 0); ctx.restore(); }
  if (q > 0 && q < 1) { ctx.fillStyle = '#fff'; ctx.fillRect(W * q - 3, 0, 6, H); }
}

const FILMS = {
  photo: [
    opens,
    (ctx, p, W, H) => { // photos fly in and find their tile
      const job = mosaic();
      ctx.drawImage(eye, 0, 0, W, H); ctx.fillStyle = `rgb(255 255 255 / ${0.5 * clamp(p * 4)})`; ctx.fillRect(0, 0, W, H);
      job.assign.forEach((photo, i) => {
        const q = ease(clamp(p * 2 - chance(i))); if (!q) return;
        const [x, y, w, h] = cellRect(job.g, i, W, H), a = chance(i + 900) * 6.28, k = mix(3, 1, q);
        ctx.save();
        ctx.translate(mix(W / 2 + W * 0.8 * Math.cos(a), x + w / 2, q), mix(H / 2 + W * 0.8 * Math.sin(a), y + h / 2, q));
        ctx.rotate((1 - q) * (chance(i + 300) * 5 - 2.5));
        ctx.drawImage(photos[photo], -w * k / 2, -h * k / 2, w * k, h * k);
        ctx.restore();
      });
    },
    (ctx, p) => paint(ctx, mosaic({ cols: p < 0.33 ? 12 : p < 0.66 ? 18 : 24 })), // more and more tiles
    toFile,
  ],
  stone: [
    opens,
    (ctx, p) => wipe(ctx, p, STYLE_FILM),
    (ctx, p) => paintStones(ctx, stones({ count: p < 0.33 ? 20 : p < 0.66 ? 32 : 44 }), 0.75), // more and more stones
    toFile,
  ],
  word: [
    (ctx, p, W, H) => { // typed letter by letter
      const all = 'LO\nVE', n = [0, 1, 2, 4, 5][Math.min(4, Math.floor(p * 6))];
      fillWord(ctx, wordOf()); // cover what is not typed yet, so the letters keep their place
      ctx.fillStyle = DARK; const typed = all.slice(0, n).replace('\n', '').length;
      for (let i = typed; i < 4; i++) ctx.fillRect(i % 2 * W / 2, Math.floor(i / 2) * H / 2, W / 2, H / 2);
    },
    (ctx, p) => wipe(ctx, p, WORD_FILM),
    (ctx, p) => paintWord(ctx, { tint: 0.3 * ease(p) }),
    toFile,
  ],
};
const eyePaint = ctx => ctx.drawImage(eye, 0, 0, ctx.canvas.width, ctx.canvas.height);
const STYLE_FILM = [eyePaint, ctx => paintStones(ctx, stones({ style: 'klimt' }), 1), ctx => paintStones(ctx, stones({ style: 'glass', count: 30 }), 0.75), ctx => paintStones(ctx, stones({ count: 20 }), 0.75)];
const WORD_FILM = [ctx => fillWord(ctx, wordOf()), ctx => paintStones(ctx, stones({ word: 'text' }), 0.75), ctx => paintWord(ctx)];
const stills = new Map();
function once(ctx, draw) { // painted once, a wipe shows it in every frame
  if (!stills.has(draw)) { const c = canvas(ctx.canvas.width, ctx.canvas.height); draw(c.getContext('2d')); stills.set(draw, c); }
  return stills.get(draw);
}

function label(ctx, text, x, y, size, fill) {
  ctx.fillStyle = fill; ctx.font = `600 ${size}px ${getComputedStyle(guide).fontFamily}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y);
}

const screen = film.querySelector('canvas');

function scene(i, on = false) { // on: carry on with the next one. All four together stay under 5 s, so no pause button is needed.
  const ctx = screen.getContext('2d'), scenes = FILMS[kind()];
  for (const b of film.querySelectorAll('li button')) b.removeAttribute('aria-current');
  [...film.querySelectorAll(`ol[data-for=${kind()}] button`)].forEach((b, k) => { if (k === i) b.setAttribute('aria-current', 'step'); });
  play(screen, on ? 1200 : 1800, p => scenes[i](ctx, p, screen.width, screen.height), on && i < 3 ? () => scene(i + 1, true) : null);
}
for (const list of film.querySelectorAll('ol')) list.querySelectorAll('button').forEach((b, i) => { b.onclick = () => scene(i); });

// ---------- one picture per setting ----------

const SHEETS = [[15, 10], [30, 20], [40, 30], [60, 40], [70, 50], [90, 60]];

// range: [min, max, value at rest]. text: what stands next to the slider. choices: a button for each of these texts.
// step: a short film from p = 0 to 1 that takes ms, a click plays it again.
const DEMOS = {
  format: { range: [0, 5, 2], text: v => iso(`${SHEETS[v].map(n => num.format(n)).join(' × ')} ${t('cm')}`), paint(ctx, v, W, H) {
    const at = ([w, h]) => { const k = W * 0.94 / 90; return [(W - w * k) / 2, (H - h * k) / 2, w * k, h * k]; };
    ctx.fillStyle = '#cdcdcd'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#8b8b8b'; ctx.lineWidth = 2; for (const s of SHEETS) ctx.strokeRect(...at(s));
    const s = coverCrop(320, 240, SHEETS[v][0] / SHEETS[v][1]), k = finished().width / 320;
    ctx.drawImage(finished(), s.x * k, s.y * k, s.w * k, s.h * k, ...at(SHEETS[v]));
  } },
  cols: { range: [8, 48, 24], text: v => num.format(v), paint: (ctx, v) => paint(ctx, mosaic({ cols: v })) },
  mix: { range: [0, 100, 50], text: v => pct.format(v / 100), paint: (ctx, v) => paint(ctx, mosaic({ cols: 24, sizes: [2, 3, 4], share: v / 100 })) },
  focus: { range: [0, 50, 28], text: v => pct.format(v / 50), paint: (ctx, v) => kind() === 'stone' ? paintStones(ctx, stones({ count: 24, area: v / 100 }), 0.75) : paint(ctx, mosaic({ cols: 16, area: v / 100 })) },
  tilt: { range: [0, 30, 12], text: v => iso(`${num.format(v)}°`), paint: (ctx, v) => paint(ctx, mosaic({ cols: 16 }), { tilt: v * Math.PI / 180 }) },
  bright: { range: [0, 100, 80], text: v => pct.format(v / 100), paint: (ctx, v) => paint(ctx, mosaic({ cols: 24 }), { bright: v / 100, colour: 0 }) },
  colour: { range: [0, 100, 50], text: v => pct.format(v / 100), paint: (ctx, v) => paint(ctx, mosaic({ cols: 24 }), { colour: v / 100 }) },
  through: { range: [0, 100, 50], text: v => pct.format(v / 100), paint: (ctx, v) => paint(ctx, mosaic({ cols: 24 }), { through: v / 100 }) },

  stones: { range: [4, 20, 11], text: v => num.format(v * 4), paint: (ctx, v) => paintStones(ctx, stones({ count: v * 4 }), 0.75) },
  joint: { range: [0, 8, 3], text: v => pct.format(v / 20), paint: (ctx, v) => paintStones(ctx, stones({ count: 28, joint: v / 20 }), 0.75) },
  dye: { range: [0, 100, 75], text: v => pct.format(v / 100), paint: (ctx, v) => paintStones(ctx, stones({ style: 'byzantine' }), v / 100) },
  text: { choices: ['textOver', 'textIn'], paint(ctx, i, W, H) {
    if (kind() === 'stone') paintStones(ctx, stones({ count: 60, text: !!i }), 0.75); else paint(ctx, mosaic({ cols: 40, text: !!i }), { bright: 1, colour: 0.6 });
    if (!i) drawTexts(ctx, [TEXT], W, H);
  } },

  form: { choices: ['text', 'shapeHeart', 'shapeStar', 'shapeCircle'], paint: (ctx, i) => paintWord(ctx, { shape: ['text', 'heart', 'star', 'circle'][i] }) },
  own: { ms: 2000, step(ctx, p, W, H) { // the figure in a picture becomes the mosaic
    this.film ??= [c => { c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); c.fillStyle = '#1b1b1b'; drawWord(c, wordOf('own'), W, H); }, c => paintWord(c, { shape: 'own', tint: 0.3 })];
    wipe(ctx, clamp(p * 1.4 - 0.4), this.film);
  } },
  edge: { choices: ['wordCut', 'wordWhole'], paint: (ctx, i) => paintWord(ctx, { shape: 'heart', whole: !!i }) },
  tint: { range: [0, 100, 60], text: v => pct.format(v / 100), paint: (ctx, v) => paintWord(ctx, { shape: 'heart', tint: v / 100 }) },

  print: { ms: 1600, step(ctx, p, W, H) { // the framed mosaic is hung on a wall
    const q = ease(clamp(p * 1.4)), w = W * 0.56, h = w * 0.75, x = (W - w) / 2, y = mix(-h * 1.3, H * 0.17, q), m = W * 0.03;
    ctx.fillStyle = '#d9d4c8'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#8a6a4a'; ctx.fillRect(0, H * 0.86, W, H * 0.14); ctx.fillStyle = '#f4f1ea'; ctx.fillRect(0, H * 0.82, W, H * 0.04);
    ctx.save(); ctx.shadowColor = '#0008'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 8; ctx.fillStyle = '#22242c'; ctx.fillRect(x - 2 * m, y - 2 * m, w + 4 * m, h + 4 * m); ctx.restore();
    ctx.fillStyle = '#fff'; ctx.fillRect(x - m * 1.4, y - m * 1.4, w + 2.8 * m, h + 2.8 * m); ctx.drawImage(finished(), x, y, w, h);
  } },
  sheets: { ms: 2000, step(ctx, p, W, H) { // eight sheets move together to one poster
    const w = W * 0.8 / 4, h = W * 0.6 / 2, x0 = W * 0.1, y0 = (H - 2 * h) / 2, S = finished();
    ctx.fillStyle = '#cdcdcd'; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 8; i++) {
      const c = i % 4, r = Math.floor(i / 4), q = 1 - ease(clamp(p * 2 - i / 8)), far = mix(0.012, 0.16, q);
      ctx.save(); ctx.translate(x0 + (c + 0.5) * w + (c - 1.5) * far * w, y0 + (r + 0.5) * h + (r - 0.5) * far * h); ctx.rotate(q * (chance(i) - 0.5) * 0.4);
      ctx.fillStyle = '#fff'; ctx.shadowColor = '#0006'; ctx.shadowBlur = 8; const e = 8 * q; ctx.fillRect(-w / 2 - e, -h / 2 - e, w + 2 * e, h + 2 * e); ctx.shadowBlur = 0;
      ctx.drawImage(S, c * S.width / 4, r * S.height / 2, S.width / 4, S.height / 2, -w / 2, -h / 2, w, h); ctx.restore();
    }
  } },
  plan: { ms: 2600, step(ctx, p, W, H) { // numbered fields get their pieces, next to the list of colours
    const colours = [DARK, GOLD, '#c91a09', '#1c929c'], rows = ['0110110', '1221221', '1222221', '1322231', '0132310', '0013100'], s = W * 0.088, x0 = W * 0.05, y0 = (H - 6 * s) / 2;
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    const field = (x, y, n, on) => { ctx.fillStyle = on ? colours[n] : '#fff'; ctx.fillRect(x, y, s, s); ctx.strokeStyle = '#888'; ctx.lineWidth = 1.5; ctx.strokeRect(x, y, s, s);
      if (on) { ctx.fillStyle = '#ffffff38'; ctx.beginPath(); ctx.arc(x + s / 2, y + s / 2, s * 0.3, 0, 7); ctx.fill(); } else label(ctx, String(n + 1), x + s / 2, y + s / 2, s * 0.46, '#1b1b1b'); };
    rows.forEach((row, y) => [...row].forEach((n, x) => field(x0 + x * s, y0 + y * s, +n, y * 7 + x < p * 25)));
    colours.forEach((c, n) => { const y = y0 + n * s * 1.6; field(W * 0.73, y, n, false); ctx.fillStyle = c; ctx.fillRect(W * 0.73 + s, y, s * 0.5, s); label(ctx, `× ${rows.join('').split(String(n)).length - 1}`, W * 0.73 + s * 2.3, y + s / 2, s * 0.42, '#1b1b1b'); });
  } },
  html: { ms: 2200, step(ctx, p, W, H) { // the pointer picks a tile, and its photo opens
    const { at: [x, y, w, h], photo } = oneTile(), q = ease(clamp(p * 3)), open = ease(clamp(p * 3 - 1.7)), s = H * 0.62;
    ctx.drawImage(finished(), 0, 0, W, H); ctx.fillStyle = `rgb(15 24 64 / ${0.6 * open})`; ctx.fillRect(0, 0, W, H);
    const cx = (x + w / 2) * W, cy = (y + h / 2) * H;
    if (q === 1) frame(ctx, x * W, y * H, w * W, GOLD);
    if (open) { const k = mix(w * W, s, open), px = mix(cx, W / 2, open), py = mix(cy, H / 2, open); ctx.fillStyle = '#fff'; ctx.fillRect(px - k / 2 - 8, py - k / 2 - 8, k + 16, k + 16); ctx.drawImage(photo, px - k / 2, py - k / 2, k, k); }
    else { const px = mix(W * 0.9, cx, q), py = mix(H * 0.95, cy, q); ctx.beginPath(); for (const [a, b] of [[0, 0], [0, 40], [10, 31], [17, 46], [24, 43], [17, 28], [30, 28]]) ctx.lineTo(px + a, py + b); ctx.closePath(); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.stroke(); }
  } },
  video: { ms: 3200, step(ctx, p, W, H) { // from one tile back to the whole picture, as the real one
    const S = finished(), k = 9 ** (1 - ease(clamp(p * 1.15))), at = kind() === 'word' ? [0.42, 0.3] : [0.35, 0.44], w = S.width / k, h = S.height / k;
    ctx.drawImage(S, at[0] * (S.width - w), at[1] * (S.height - h), w, h, 0, 0, W, H);
    ctx.fillStyle = '#0009'; ctx.fillRect(0, H - 44, W, 44); ctx.fillStyle = '#fff6'; ctx.fillRect(56, H - 25, W - 76, 6); ctx.fillStyle = GOLD; ctx.fillRect(56, H - 25, (W - 76) * p, 6);
    ctx.fillStyle = '#fff'; ctx.beginPath(); if (p < 1) { ctx.rect(20, H - 33, 7, 22); ctx.rect(33, H - 33, 7, 22); } else { ctx.moveTo(20, H - 34); ctx.lineTo(42, H - 22); ctx.lineTo(20, H - 10); } ctx.fill();
  } },

  brush: { pins: [], start(ctx) { // a frame travels to the pupil and leaves a block there
    const spot = { u: 0.5, v: 0.5, s: 4 }, cell = ctx.canvas.width / 20;
    this.pins = [];
    play(this, 1800, p => {
      this.pins = p > 0.7 ? [spot] : []; this.show(ctx);
      const q = ease(clamp(p / 0.6)), x = Math.round(mix(1, 8, q)), y = Math.round(mix(10, 6, q)); // steps from tile to tile, like the real one
      if (p < 1) frame(ctx, x * cell, y * cell, 4 * cell, '#fff');
    });
  }, show(ctx) {
    paint(ctx, mosaic({ pins: this.pins }));
    const cell = ctx.canvas.width / 20;
    for (const [x, y, s] of pinnedBlocks(this.pins, 20, 15)) frame(ctx, x * cell, y * cell, s * cell, '#e9b52f');
  }, click(ctx, u, v) {
    stop(this);
    const hit = pinnedBlocks(this.pins, 20, 15).find(([x, y, s]) => u * 20 >= x && u * 20 < x + s && v * 15 >= y && v * 15 < y + s);
    this.pins = hit ? this.pins.filter(p => pinnedBlocks([p], 20, 15)[0].join() !== hit.join()) : [...this.pins, { u, v, s: 4 }];
    this.show(ctx);
  } },

  repeats: { range: [0, 6, 3], text: v => num.format(v), paint: (ctx, v) => paint(ctx, mosaic({ cols: 16, gap: v })) },

  swap: { swaps: [], start(ctx) { // a frame travels to a tile, which then turns over to another photo
    const cell = ctx.canvas.width / 12; this.swaps = [];
    play(this, 1800, p => {
      const q = ease(clamp(p / 0.6)), x = Math.round(mix(1, 8, q)), y = Math.round(mix(7, 3, q));
      this.swaps = p > 0.75 ? [[44, 7]] : []; this.show(ctx);
      if (p < 1) frame(ctx, x * cell, y * cell, cell, '#fff');
    });
  }, show(ctx) {
    const job = mosaic({ cols: 12 }), cell = ctx.canvas.width / 12, at = i => [i % 12 * cell, Math.floor(i / 12) * cell];
    const assign = [...job.assign], cells = photos.map(() => []);
    for (const [i, by] of this.swaps) assign[i] = (assign[i] + by) % photos.length;
    assign.forEach((p, i) => cells[p].push(i));
    paint(ctx, { ...job, cells });
    for (const [i] of this.swaps) frame(ctx, ...at(i), cell, '#e9b52f');
  }, click(ctx, u, v) {
    stop(this);
    const i = Math.floor(v * 9) * 12 + Math.floor(u * 12), old = this.swaps.find(s => s[0] === i);
    if (old) old[1] += 7; else this.swaps.push([i, 7]);
    this.show(ctx);
  } },

  shuffle: { seed: 1, button: 'shuffle', start(ctx) { // tiles turn over in a wave
    const { width: W, height: H } = ctx.canvas, old = painted(mosaic({ seed: this.seed }), W, H), next = painted(mosaic({ seed: ++this.seed }), W, H), s = W / 20;
    play(this, 1400, p => {
      ctx.fillStyle = '#16245c'; ctx.fillRect(0, 0, W, H);
      for (let y = 0; y < 15; y++) for (let x = 0; x < 20; x++) {
        const q = clamp(p * 2.2 - (x + y) / 33 * 1.2), w = s * Math.abs(Math.cos(q * Math.PI));
        ctx.drawImage(q < 0.5 ? old : next, x * s, y * s, s, s, x * s + (s - w) / 2, y * s, w, s);
      }
    });
  } },

  archive: { size: [1120, 300], ms: 2200, step(ctx, p, W, H) { // photos hop out of the ZIP file
    const s = 84, x0 = 330;
    ctx.fillStyle = '#e3e3e3'; ctx.fillRect(0, 0, W, H);
    const open = ease(clamp(p * 6)), shake = Math.sin(p * 60) * 4 * (1 - p) * open;
    for (let i = 0; i < 27; i++) {
      const q = ease(clamp(p * 2.4 - 0.2 - i / 27 * 1.2)); if (!q) continue;
      const k = s * mix(0.4, 1, q), x = mix(150, x0 + (i % 9) * (s + 3) + s / 2, q), y = mix(110, 21 + Math.floor(i / 9) * (s + 3) + s / 2, q) - Math.sin(q * Math.PI) * 60;
      ctx.save(); ctx.translate(x, y); ctx.rotate((1 - q) * (chance(i) * 4 - 2)); ctx.drawImage(photos[i * 7 % photos.length], -k / 2, -k / 2, k, k); ctx.restore();
    }
    ctx.save(); ctx.translate(shake, 0);
    ctx.fillStyle = '#16245c'; ctx.fillRect(70, 90, 160, 170);
    ctx.save(); ctx.translate(70, 90); ctx.rotate(-0.35 * open); ctx.fillStyle = '#26377c'; ctx.fillRect(0, -34, 160, 34); ctx.restore(); // lid
    label(ctx, 'ZIP', 150, 178, 46, '#fff'); ctx.restore();
  } },
};

function frame(ctx, x, y, s, colour) {
  ctx.lineWidth = 9; ctx.strokeStyle = '#000'; ctx.strokeRect(x, y, s, s);
  ctx.lineWidth = 5; ctx.strokeStyle = colour; ctx.strokeRect(x, y, s, s);
}

function build(box) {
  const name = box.dataset.demo, demo = DEMOS[name], c = canvas(...demo.size ?? [560, 420]), ctx = c.getContext('2d');
  c.ariaHidden = 'true'; box.append(c); demo.built = true; // the text next to it says the same
  if (demo.step) {
    const step = p => demo.step(ctx, p, c.width, c.height);
    demo.start = () => play(demo, demo.ms, step); demo.click = demo.start; demo.rest = () => step(1);
  }
  if (demo.click) c.onclick = e => { const r = c.getBoundingClientRect(); demo.click(ctx, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); };
  if (demo.range) {
    const [min, max, rest] = demo.range, input = document.createElement('input'), value = document.createElement('span'), key = box.parentElement.firstElementChild.dataset.t;
    Object.assign(input, { type: 'range', min, max, value: rest, dir: 'ltr', ariaLabel: t(key) }); input.dataset.aria = key;
    const show = v => { input.value = v; value.textContent = input.ariaValueText = demo.text(v); demo.paint(ctx, v, c.width, c.height); };
    input.oninput = () => { stop(demo); show(+input.value); };
    demo.start = () => { // once through the whole range, then rest
      let last;
      play(demo, 2600, p => {
        const v = Math.round(p < 0.65 ? mix(min, max, ease(p / 0.65)) : mix(max, rest, ease((p - 0.65) / 0.35)));
        if (v !== last || p === 1) show(last = v);
      });
    };
    demo.rest = () => show(+input.value);
    input.value = rest; dial(box, input, value);
  } else if (demo.choices) {
    let now = 0;
    const show = i => { now = i; buttons.forEach((b, k) => { b.ariaPressed = k === i; }); demo.paint(ctx, i, c.width, c.height); };
    const buttons = demo.choices.map((key, i) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.t = key; b.textContent = t(key); b.onclick = () => { stop(demo); show(i); }; return b; });
    demo.start = () => { let last; play(demo, 1100 * buttons.length, p => { const i = Math.floor(p * buttons.length) % buttons.length; if (i !== last) show(last = i); }); }; // each once, then the first
    demo.rest = () => show(now);
    dial(box, ...buttons);
  } else if (demo.button) {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.t = demo.button; b.textContent = t(demo.button);
    b.onclick = () => demo.start(ctx); dial(box, b); demo.rest = () => paint(ctx, mosaic({ seed: demo.seed }));
  } else if (demo.show) demo.rest = () => demo.show(ctx);
  demo.begin = () => demo.start(ctx);
  for (const type of ['click', 'input']) box.addEventListener(type, () => seen.unobserve(box)); // someone is trying it, so it no longer moves by itself
}

function dial(box, ...parts) { const d = document.createElement('div'); d.className = 'dial'; d.append(...parts); box.append(d); }

const seen = new IntersectionObserver(entries => {
  for (const e of entries) if (e.isIntersecting) { seen.unobserve(e.target); DEMOS[e.target.dataset.demo].begin(); }
}, { root: guide, threshold: 0.7 });

let turn;
/** Shows the guide for one kind of mosaic: photo, stone or word. */
function select(name) {
  for (const key of [...running.keys()]) stop(key);
  guide.dataset.kind = name; seen.disconnect();
  for (const b of film.querySelectorAll('#guideKinds button')) b.ariaPressed = b.value === name;
  scene(0, !still.matches);
  const todo = [...guide.querySelectorAll('[data-style], [data-demo]')].filter(el => !el.closest('[data-for]')?.matches(`:not([data-for~=${name}])`));
  clearTimeout(turn); next();
  function next() { // one picture at a time, laying stones takes a moment
    const el = todo.shift(); if (!el) return;
    if (el.dataset.style) { if (!el.dataset.done) paintStones(el.getContext('2d'), stones({ style: el.dataset.style, count: 28 }), 0.85); el.dataset.done = 1; }
    else {
      const demo = DEMOS[el.dataset.demo];
      if (!demo.built) build(el);
      demo.rest(); seen.observe(el); // moves once when it scrolls into view
    }
    turn = setTimeout(next, 20);
  }
}
for (const b of film.querySelectorAll('#guideKinds button')) b.onclick = () => select(b.value);
for (const b of document.querySelectorAll('#guideMore button')) b.onclick = () => { select(b.value); guide.scrollTop = 0; film.querySelector(`[value=${b.value}]`).focus(); };
document.getElementById('guideStart').onclick = () => { guide.close(); document.querySelector(`#modes [value=${kind()}]`).click(); };

/** name: the kind of mosaic to begin with. */
export function openGuide(name) {
  if (!eye) draw();
  guide.showModal(); guide.scrollTop = 0;
  select(name);
}

guide.addEventListener('close', () => { clearTimeout(turn); seen.disconnect(); for (const key of [...running.keys()]) stop(key); });
