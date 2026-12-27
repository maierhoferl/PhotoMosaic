// Moving pictures for the guide. They run the real mosaic code on the eye from the empty sheet and on drawn stand-in photos.
import { SUB, FEAT, boxMeans, layoutBlocks, splitBlocks, shrinkMeans, blockFeatures, matchTiles, meanRGB, pinnedBlocks, coverCrop, cellRect, paintPhoto, trace } from './core.js?v=46118c70';
import { eyeColor } from './eye.js?v=46118c70';
import { t, iso, num, pct } from './i18n.js?v=46118c70';

const guide = document.getElementById('guide'), film = document.getElementById('film');
const still = matchMedia('(prefers-reduced-motion: reduce)');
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

let eye, photos, photoFeat, means;

function draw() { // once, when the guide is first opened
  eye = canvas(320, 240);
  const ctx = eye.getContext('2d', { willReadFrequently: true }), image = ctx.createImageData(320, 240);
  for (let y = 0, i = 0; y < 240; y++) for (let x = 0; x < 320; x++, i += 4) image.data.set([...eyeColor(x / 160 - 1, (y - 120) / 160, 0.75, [0, 0], 1), 255], i);
  ctx.putImageData(image, 0, 0);
  eye.data = image.data;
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
function mosaic({ cols = 20, sizes = [], share = 0, seed = 1, pins = [], gap = null, area = 0 } = {}) { // the same steps as match() in app.js
  const key = JSON.stringify([cols, sizes, share, seed, pins, gap, area]);
  if (jobs.has(key)) return jobs.get(key);
  const rows = Math.round(cols * 0.75), div = area ? 4 : 1, fine = boxMeans(eye.data, 320, 240, { x: 0, y: 0, w: 320, h: 240 }, cols * SUB * div, rows * SUB * div), grid = shrinkMeans(fine, cols * SUB * div, rows * SUB * div, div);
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

const FILM = [
  (ctx, p, W, H) => { // the eye opens
    const open = H * ease(p);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.beginPath(); ctx.ellipse(W / 2, H / 2, W * 0.8, open * 0.85, 0, 0, 7); ctx.clip();
    ctx.drawImage(eye, 0, 0, W, H); ctx.restore();
  },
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
  (ctx, p) => paint(ctx, mosaic(), { bright: LOOK.bright * ease(p), colour: LOOK.colour * ease(p) }), // brightness and colour turned up
  (ctx, p, W, H) => { // the picture becomes a file
    const q = ease(clamp(p * 1.4)), w = mix(W, W * 0.56, q), h = w * 0.75, x = (W - w) / 2, y = mix(0, H * 0.2, q), m = W * 0.05 * q, foot = H * 0.17 * q, fold = W * 0.09 * q;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#fff'; ctx.beginPath();
    for (const at of [[x - m, y - m - fold], [x + w + m - fold, y - m - fold], [x + w + m, y - m], [x + w + m, y + h + foot], [x - m, y + h + foot]]) ctx.lineTo(...at);
    ctx.fill();
    ctx.fillStyle = '#8d9ddb'; ctx.beginPath(); ctx.moveTo(x + w + m - fold, y - m - fold); ctx.lineTo(x + w + m, y - m); ctx.lineTo(x + w + m - fold, y - m); ctx.fill();
    ctx.drawImage(finished ??= painted(mosaic(), W, H), x, y, w, h);
    ctx.globalAlpha = clamp(p * 3 - 2); label(ctx, 'JPEG', W / 2, y + h + foot / 2, H * 0.09, '#16245c'); ctx.globalAlpha = 1;
  },
];
let finished;

function label(ctx, text, x, y, size, fill) {
  ctx.fillStyle = fill; ctx.font = `600 ${size}px ${getComputedStyle(guide).fontFamily}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y);
}

const steps = [...film.querySelectorAll('button')], screen = film.querySelector('canvas');

function scene(i, on = false) { // on: carry on with the next one. All four together stay under 5 s, so no pause button is needed.
  const ctx = screen.getContext('2d');
  steps.forEach((b, k) => k === i ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'));
  play(screen, on ? 1200 : 1800, p => FILM[i](ctx, p, screen.width, screen.height), on && i < 3 ? () => scene(i + 1, true) : null);
}
steps.forEach((b, i) => { b.onclick = () => scene(i); });

// ---------- one picture per setting ----------

const SHEETS = [[15, 10], [30, 20], [40, 30], [60, 40], [70, 50], [90, 60]];

// range: [min, max, value at rest]. text: what stands next to the slider.
const DEMOS = {
  format: { range: [0, 5, 2], text: v => iso(`${SHEETS[v].map(n => num.format(n)).join(' × ')} ${t('cm')}`), paint(ctx, v, W, H) {
    const at = ([w, h]) => { const k = W * 0.94 / 90; return [(W - w * k) / 2, (H - h * k) / 2, w * k, h * k]; };
    ctx.fillStyle = '#cdcdcd'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#8b8b8b'; ctx.lineWidth = 2; for (const s of SHEETS) ctx.strokeRect(...at(s));
    const s = coverCrop(320, 240, SHEETS[v][0] / SHEETS[v][1]), k = W / 320;
    this.picture ??= painted(mosaic({ cols: 32 }), W, H);
    ctx.drawImage(this.picture, s.x * k, s.y * k, s.w * k, s.h * k, ...at(SHEETS[v]));
  } },
  cols: { range: [8, 48, 24], text: v => num.format(v), paint: (ctx, v) => paint(ctx, mosaic({ cols: v })) },
  mix: { range: [0, 100, 50], text: v => pct.format(v / 100), paint: (ctx, v) => paint(ctx, mosaic({ cols: 24, sizes: [2, 3, 4], share: v / 100 })) },
  focus: { range: [0, 50, 28], text: v => pct.format(v / 50), paint: (ctx, v) => paint(ctx, mosaic({ cols: 16, area: v / 100 })) },
  tilt: { range: [0, 30, 12], text: v => iso(`${num.format(v)}°`), paint: (ctx, v) => paint(ctx, mosaic({ cols: 16 }), { tilt: v * Math.PI / 180 }) },
  bright: { range: [0, 100, 80], text: v => pct.format(v / 100), paint: (ctx, v) => paint(ctx, mosaic({ cols: 24 }), { bright: v / 100, colour: 0 }) },
  colour: { range: [0, 100, 50], text: v => pct.format(v / 100), paint: (ctx, v) => paint(ctx, mosaic({ cols: 24 }), { colour: v / 100 }) },
  through: { range: [0, 100, 50], text: v => pct.format(v / 100), paint: (ctx, v) => paint(ctx, mosaic({ cols: 24 }), { through: v / 100 }) },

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

  archive: { size: [1120, 300], start(ctx) { // photos hop out of the ZIP file
    const { width: W, height: H } = ctx.canvas, s = 84, x0 = 330;
    play(this, 2200, p => {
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
    });
  }, click(ctx) { this.start(ctx); } },
};

function frame(ctx, x, y, s, colour) {
  ctx.lineWidth = 9; ctx.strokeStyle = '#000'; ctx.strokeRect(x, y, s, s);
  ctx.lineWidth = 5; ctx.strokeStyle = colour; ctx.strokeRect(x, y, s, s);
}

function build(box) {
  const name = box.dataset.demo, demo = DEMOS[name], c = canvas(...demo.size ?? [560, 420]), ctx = c.getContext('2d');
  c.ariaHidden = 'true'; box.append(c); // the text next to it says the same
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
    dial(box, input, value); show(rest);
  } else if (demo.button) {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.t = demo.button; b.textContent = t(demo.button);
    b.onclick = () => demo.start(ctx); dial(box, b); paint(ctx, mosaic());
  } else if (demo.show) demo.show(ctx);
  demo.begin = () => demo.start(ctx);
}

function dial(box, ...parts) { const d = document.createElement('div'); d.className = 'dial'; d.append(...parts); box.append(d); }

const seen = new IntersectionObserver(entries => {
  for (const e of entries) if (e.isIntersecting) { seen.unobserve(e.target); DEMOS[e.target.dataset.demo].begin(); }
}, { root: guide, threshold: 0.7 });

export function openGuide() {
  const boxes = guide.querySelectorAll('[data-demo]');
  if (!eye) { draw(); boxes.forEach(build); }
  guide.showModal(); guide.scrollTop = 0;
  scene(0, !still.matches);
  boxes.forEach(b => seen.observe(b)); // each one moves once when it scrolls into view
}

guide.addEventListener('close', () => { seen.disconnect(); for (const key of [...running.keys()]) stop(key); });
