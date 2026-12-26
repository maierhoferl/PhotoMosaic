import { tiltOf, tiltScale, pinnedBlocks, overlaps, SUB, FEAT, coverCrop, gridFor, boxMeans, layoutBlocks, blockFeatures, meanRGB, correction, fingerprint, isDuplicate, jpegDpiHeader } from './core.js';
import { listZipImages } from './zip.js';
import { eyeColor } from './eye.js';
import { LANGS, FLAGS, setLang, startLang, t, iso, rich, num, pct } from './i18n.js';

const $ = id => document.getElementById(id);
const MINI = 96, CACHE = 512, MAIN = 1600, PREVIEW = 1800;

const FORMATS = {
  fmtPrint: [[10, 15], [13, 18], [20, 20], [20, 30], [30, 30], [30, 40], [40, 60], [50, 70], [60, 90]].map(([w, h]) => ['', w, h, 'cm']),
  DIN: [['A4', 21, 29.7], ['A3', 29.7, 42], ['A2', 42, 59.4], ['A1', 59.4, 84.1], ['A0', 84.1, 118.9]].map(f => [...f, 'cm']),
  fmtScreen: [['Full HD', 1080, 1920], ['QHD', 1440, 2560], ['4K', 2160, 3840], ['5K', 2880, 5120], ['square', 2160, 2160]].map(f => [...f, 'px']),
};
const measure = (w, h, unit) => iso(`${num.format(w)} × ${num.format(h)} ${unit === 'cm' ? t('cm') : unit}`);

function fillFormats() {
  const f = $('format'), value = f.value || JSON.stringify([30, 40, 'cm']);
  f.replaceChildren(new Option(t('fmtMain'), 'main'), new Option(t('fmtCustom'), 'custom'));
  for (const [key, list] of Object.entries(FORMATS)) {
    const g = document.createElement('optgroup'); g.label = t(key);
    for (const [name, w, h, unit] of list) g.append(new Option([name && t(name), unit === 'px' ? measure(h, w, unit) : name || measure(w, h, unit)].filter((v, i, all) => v && all.indexOf(v) === i).join(' '), JSON.stringify([w, h, unit])));
    f.append(g);
  }
  f.value = value;
}

let main = null;      // { canvas, data, name }
let photos = [];      // { file: { name, open() }, blob, mini, w, h, fp }
let dupes = [];
let job = null;       // last finished match, everything needed to paint it
let pins = [];        // hand-placed blocks { u, v, s }
let prev = null;      // match whose photos stay put while only pins change
let seed = 1, jobId = 0, timer = 0, frame = 0, saving = false, importing = false;

// ---------- images ----------

function makeCanvas(w, h, readback = true) {
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  const ctx = c.getContext('2d', { willReadFrequently: readback, alpha: false });
  if (!ctx) throw new Error('canvas');
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); // transparent images land on white
  return [c, ctx];
}
function scaled(src, w, h, scale) {
  const [c, ctx] = makeCanvas(w * scale, h * scale);
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return c;
}
const pixels = c => c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
const toJpeg = (c, q) => new Promise((ok, fail) => c.toBlob(b => b ? ok(b) : fail(new Error('encode')), 'image/jpeg', q));

async function setMain(file) {
  if (!file) return;
  try {
    const bmp = await createImageBitmap(file);
    const canvas = scaled(bmp, bmp.width, bmp.height, Math.min(1, MAIN / Math.max(bmp.width, bmp.height)));
    bmp.close();
    main = { canvas, data: pixels(canvas), name: file.name };
  } catch { return say('mainBad', { name: file.name }); }
  const t = $('mainThumb'), s = 180 / Math.max(main.canvas.width, main.canvas.height), small = scaled(main.canvas, main.canvas.width, main.canvas.height, s);
  t.width = small.width; t.height = small.height; t.getContext('2d').drawImage(small, 0, 0); t.hidden = false;
  showMainLabel(); say(); update();
}

function showMainLabel() {
  if (main) $('mainLabel').textContent = t('mainSwap', { name: main.name });
  else { rich($('mainLabel'), t('mainPick')); $('mainLabel').append(document.createElement('br'), t('mainDrop')); }
}

async function readPhoto(file) {
  const bmp = await createImageBitmap(await file.open()), { width: w, height: h } = bmp, short = Math.min(w, h);
  const mid = scaled(bmp, w, h, Math.min(1, CACHE / short)); bmp.close();
  const mini = scaled(mid, mid.width, mid.height, Math.min(1, MINI / Math.min(mid.width, mid.height)));
  return { file, w, h, mini, blob: await toJpeg(mid, 0.9), fp: { ...fingerprint(pixels(mini), mini.width, mini.height), aspect: w / h } };
}

async function addPhotos(files) {
  const picked = [...files];
  if (!picked.length || importing) return;
  importing = true; $('libFiles').disabled = $('clear').disabled = true;
  const bar = $('progress'); bar.hidden = false; bar.removeAttribute('value');
  const notes = []; files = [];
  for (const f of picked) {
    if (!/\.zip$/i.test(f.name)) { files.push({ name: f.name, open: async () => f }); continue; }
    try {
      const found = await listZipImages(f);
      for (const image of found) files.push(image);
      if (!found.length) notes.push(['zipEmpty', { name: f.name }]);
    } catch { notes.push(['zipBad', { name: f.name }]); }
  }
  bar.max = files.length || 1; bar.value = 0;
  let next = 0, bad = 0;
  const work = async () => {
    while (next < files.length) {
      const file = files[next++];
      try {
        const p = await readPhoto(file), i = photos.findIndex(q => isDuplicate(p.fp, q.fp));
        if (i >= 0) { // keep the sharper copy
          const better = p.w * p.h > photos[i].w * photos[i].h;
          dupes.push(better ? photos[i] : p); if (better) photos[i] = p;
        } else photos.push(p);
      } catch { bad++; }
      bar.value++;
    }
  };
  await Promise.all([work(), work(), work(), work()]);
  importing = false; $('libFiles').disabled = $('clear').disabled = false; bar.hidden = true;
  if (bad) notes.push(['unreadable', { n: bad }]);
  showLibrary(notes);
}

let libNotes = [];

function showLibrary(notes = []) { libNotes = notes; renderLibrary(); update(); }

function renderLibrary() {
  const removed = t('dupes', { n: dupes.length });
  $('dupes').firstElementChild.textContent = removed;
  $('libInfo').textContent = [photos.length ? t('count', { n: photos.length }) : t('noPhotos'), dupes.length && removed, ...libNotes.map(n => t(...n))].filter(Boolean).join('  ');
  $('clear').hidden = !photos.length;
  $('thumbs').replaceChildren(...photos.map(p => {
    const d = document.createElement('div'), b = document.createElement('button');
    b.type = 'button'; b.textContent = '×'; b.ariaLabel = b.title = t('remove', { name: p.file.name });
    b.onclick = () => { photos = photos.filter(q => q !== p); showLibrary(); };
    d.append(p.mini, b); return d;
  }));
  $('dupes').hidden = !dupes.length;
  $('dupeThumbs').replaceChildren(...dupes.map(p => {
    const b = document.createElement('button'); b.type = 'button'; b.ariaLabel = b.title = t('restore', { name: p.file.name }); b.append(p.mini);
    b.onclick = () => { dupes = dupes.filter(q => q !== p); photos.push(p); showLibrary(); };
    return b;
  }));
}

// ---------- layout ----------

function output() {
  const f = $('format').value, mainAspect = main ? main.canvas.width / main.canvas.height : 4 / 3;
  const positive = id => Math.max(1, +$(id).value || 1);
  let w, h, unit;
  if (f === 'main') { const l = positive('long'); unit = 'cm'; [w, h] = mainAspect > 1 ? [l, l / mainAspect] : [l * mainAspect, l]; }
  else if (f === 'custom') { w = positive('cw'); h = positive('ch'); unit = $('unit').value; }
  else {
    [w, h, unit] = JSON.parse(f);
    if ($('orient').value === 'l' || ($('orient').value === 'auto' && mainAspect > 1)) [w, h] = [h, w];
  }
  const dpi = unit === 'cm' ? +$('dpi').value : 96, k = unit === 'cm' ? dpi / 2.54 : 1;
  return { w, h, unit, dpi, W: Math.round(w * k), H: Math.round(h * k), mainAspect };
}

const blockSizes = () => [...document.querySelectorAll('[name=size]:checked')].map(c => +c.value);

let shown = null; // grid described below the settings

function describe(g) {
  shown = g;
  const size = s => measure(g.w / g.cols * s, g.h / g.rows * s, g.unit), top = g.blocks.reduce((m, b) => Math.max(m, b[2]), 1);
  $('tileInfo').textContent = t(top > 1 ? 'infoRange' : 'infoEach', { n: num.format(g.blocks.length), a: size(1), b: size(top) });
}

function grid() {
  const o = output(), cols = Math.max(1, Math.min(+$('cols').value, Math.floor(o.W / 8)));
  return { ...o, ...gridFor(o.W, o.H, cols, +$('aspect').value) };
}

function layout() {
  const g = grid(), o = g, f = $('format').value;
  $('customRow').hidden = f !== 'custom'; $('longRow').hidden = f !== 'main';
  $('orientRow').hidden = f === 'main' || f === 'custom'; $('dpiRow').hidden = o.unit !== 'cm';
  $('posRow').hidden = !main || Math.abs(o.mainAspect / (o.W / o.H) - 1) < 0.01;
  $('shareRow').hidden = !blockSizes().length;
  const unit = o.unit === 'cm' ? t('cm') : o.unit;
  $('dimW').textContent = `${num.format(o.w)} ${unit}`; $('dimH').textContent = `${num.format(o.h)} ${unit}`;
  showPins(g);
  for (const out of document.querySelectorAll('output')) { const v = +$(out.htmlFor.value).value; out.textContent = out.htmlFor.value === 'cols' ? num.format(v) : out.htmlFor.value === 'tilt' ? iso(`${num.format(v)}°`) : pct.format(v / 100); }
  return g;
}

// ---------- mosaic ----------

let worker = null;

function update(keepFrom = null) { // anything that changes which photo goes where
  prev = keepFrom;
  layout(); job = null; jobId++; buttons(); if (!saving) say();
  clearTimeout(timer); timer = setTimeout(match, 120);
}

function match() {
  const g = layout();
  const sizes = blockSizes(), share = $('share').value / 100, pinned = pinnedBlocks(pins, g.cols, g.rows);
  if (!main) { g.blocks = layoutBlocks(null, g.cols, g.rows, sizes, share, seed, pinned); describe(g); return paintEmpty(g); }
  const { canvas: c, data } = main;
  const crop = coverCrop(c.width, c.height, g.W / g.H, $('pos').value / 100);
  const means = boxMeans(data, c.width, c.height, crop, g.cols * SUB, g.rows * SUB);
  g.blocks = layoutBlocks(means, g.cols, g.rows, sizes, share, seed, pinned); describe(g);
  if (!photos.length) return paintEmpty(g);
  const cellFeat = blockFeatures(means, g.cols, g.blocks);
  const photoFeat = new Float32Array(photos.length * FEAT);
  const aspect = Math.round(g.aspect * 20) / 20; // coarse steps, so the per-photo cache survives most grid changes
  photos.forEach((p, i) => {
    if (p.aspect !== aspect) { p.aspect = aspect; p.feat = boxMeans(pixels(p.mini), p.mini.width, p.mini.height, coverCrop(p.mini.width, p.mini.height, aspect), SUB, SUB); }
    photoFeat.set(p.feat, i * FEAT);
  });
  let keep = null;
  if (prev) {
    const old = new Map();
    prev.cells.forEach((list, p) => list.forEach(i => old.set(prev.g.blocks[i].join(), p)));
    keep = Int32Array.from(g.blocks, b => old.get(b.join()) ?? -1);
  }
  const pending = { g, seed, photos: [...photos], cellFeat, photoFeat }, id = ++jobId;
  worker?.terminate(); // an outdated run would only delay this one
  worker = new Worker('worker.js', { type: 'module' });
  worker.onerror = () => say('failed');
  worker.onmessage = ({ data: r }) => {
    if (r.id !== id || id !== jobId) return;
    pending.cells = photos.map(() => []);
    r.assign.forEach((p, i) => pending.cells[p].push(i));
    pending.means = photos.map((_, i) => meanRGB(photoFeat, i));
    job = pending; buttons(); repaint();
  };
  worker.postMessage({ id, cellFeat, photoFeat, cols: g.cols, rows: g.rows, blocks: g.blocks, seed, keep });
}

function cellRect(g, i, W, H) {
  const [x, y, s] = g.blocks[i], x0 = Math.round(x * W / g.cols), y0 = Math.round(y * H / g.rows);
  return [x0, y0, Math.round((x + s) * W / g.cols) - x0, Math.round((y + s) * H / g.rows) - y0];
}

const look = () => ({ bright: $('bright').value / 100, colour: $('colour').value / 100, tilt: $('tilt').value * Math.PI / 180 });

/** Draw every tile that uses photo p. Tilted photos are enlarged to cover their own tile, so no gaps appear. */
function paintPhoto(ctx, j, p, img, iw, ih, W, H, { bright, colour, tilt }) {
  const s = coverCrop(iw, ih, j.g.aspect);
  for (const i of j.cells[p]) {
    let r = cellRect(j.g, i, W, H);
    const { mul, scr } = correction(j.means[p], meanRGB(j.cellFeat, i), bright, colour);
    ctx.globalCompositeOperation = 'source-over';
    if (tilt) {
      const [x, y, w, h] = r, angle = tilt * tiltOf(j.g.blocks[i], j.seed), k = tiltScale(angle, w, h);
      ctx.translate(x + w / 2, y + h / 2); ctx.rotate(angle);
      r = [-w * k / 2, -h * k / 2, w * k, h * k];
      ctx.shadowColor = '#0008'; ctx.shadowBlur = W / j.g.cols * 0.12;
    }
    ctx.drawImage(img, s.x, s.y, s.w, s.h, ...r);
    ctx.shadowColor = 'transparent';
    if (Math.min(...mul) < 255) { ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = `rgb(${mul})`; ctx.fillRect(...r); }
    if (Math.max(...scr) > 0) { ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = `rgb(${scr})`; ctx.fillRect(...r); }
    ctx.resetTransform();
  }
}

function previewContext(g) {
  const c = $('preview'), s = Math.min(1, PREVIEW / Math.max(g.W, g.H));
  c.width = Math.round(g.W * s); c.height = Math.round(g.H * s);
  const ctx = c.getContext('2d', { willReadFrequently: true, alpha: false });
  ctx.imageSmoothingQuality = 'high'; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  return ctx;
}

function repaint() { // brightness/colour/tilt only: same photo in every tile
  layout(); cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => {
    if (!job) return;
    const ctx = previewContext(job.g), { width: W, height: H } = ctx.canvas, now = look();
    job.photos.forEach((p, i) => paintPhoto(ctx, job, i, p.mini, p.mini.width, p.mini.height, W, H, now));
  });
}

function paintEmpty(g) { // the sheet with its grid, filled with whatever is there already
  cancelAnimationFrame(frame);
  if (!main && !photos.length) return paintEye(g);
  const ctx = previewContext(g), { width: W, height: H } = ctx.canvas;
  if (main) { const c = main.canvas, s = coverCrop(c.width, c.height, g.W / g.H, $('pos').value / 100); ctx.drawImage(c, s.x, s.y, s.w, s.h, 0, 0, W, H); }
  photos.slice(0, g.blocks.length).forEach((p, i) => { const s = coverCrop(p.mini.width, p.mini.height, g.aspect); ctx.drawImage(p.mini, s.x, s.y, s.w, s.h, ...cellRect(g, i, W, H)); });
  ctx.fillStyle = main ? '#ffffff80' : '#c4c4c4';
  g.blocks.forEach((_, i) => { const [x, y, w, h] = cellRect(g, i, W, H); ctx.fillRect(x, y, w, 2); ctx.fillRect(x, y, 2, h); });
}

// Nothing chosen yet: the settings already work on an eye laid in tesserae that follows the pointer.
let gaze = [0, 0];

function paintEye(g) {
  const ctx = previewContext(g), { width: W, height: H } = ctx.canvas, gap = Math.max(1, Math.round(W / g.cols * 0.07));
  ctx.fillStyle = '#d6d6d6'; ctx.fillRect(0, 0, W, H);
  g.blocks.forEach((_, i) => {
    const [x, y, w, h] = cellRect(g, i, W, H);
    ctx.fillStyle = `rgb(${eyeColor((x + w / 2 - W / 2) / W * 2, (y + h / 2 - H / 2) / W * 2, H / W, gaze, i)})`;
    ctx.fillRect(x, y, w - gap, h - gap);
  });
}

$('stage').onpointermove = e => {
  if (main || photos.length || !shown || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const r = $('preview').getBoundingClientRect(), to = (v, from, size) => Math.max(-1, Math.min(1, (v - from) / size * 2 - 1));
  gaze = [to(e.clientX, r.left, r.width), to(e.clientY, r.top, r.height)];
  cancelAnimationFrame(frame); frame = requestAnimationFrame(() => { if (!main && !photos.length) paintEye(shown); });
};

// ---------- placing blocks by hand ----------

let cursor = null; // block under the pointer or keyboard cursor
const brush = () => +document.querySelector('[name=brush]:checked').value;

function place(el, [x, y, s], g) {
  Object.assign(el.style, { left: `${100 * x / g.cols}%`, top: `${100 * y / g.rows}%`, width: `${100 * s / g.cols}%`, height: `${100 * s / g.rows}%` });
}

function showPins(g) {
  const on = brush() > 0;
  $('stage').classList.toggle('placing', on); $('preview').tabIndex = on ? 0 : -1;
  $('marks').replaceChildren(...(on ? pinnedBlocks(pins, g.cols, g.rows) : []).map(b => { const d = document.createElement('div'); place(d, b, g); return d; }));
  $('unpin').hidden = !pins.length; $('unpin').textContent = t('unpin', { n: pins.length });
  $('brushHint').hidden = !on;
  if (!on || (cursor && (cursor[0] + cursor[2] > g.cols || cursor[1] + cursor[2] > g.rows))) cursor = null;
  showCursor(g);
}

const samePin = (b, g) => pinnedBlocks(pins, g.cols, g.rows).find(p => p.join() === b.join());

function showCursor(g) {
  $('ghost').hidden = !cursor;
  if (cursor) { place($('ghost'), cursor, g); $('ghost').classList.toggle('remove', !!samePin(cursor, g)); }
}

function aim(e) { // block centred on the pointer, or the placed block of that size it points at
  const r = $('preview').getBoundingClientRect(), g = grid(), s = Math.min(brush(), g.cols, g.rows);
  const x = (e.clientX - r.left) / r.width * g.cols, y = (e.clientY - r.top) / r.height * g.rows;
  const at = (v, n) => Math.min(n - s, Math.max(0, Math.round(v - s / 2)));
  cursor = pinnedBlocks(pins, g.cols, g.rows).find(b => b[2] === s && x >= b[0] && x < b[0] + s && y >= b[1] && y < b[1] + s) ?? [at(x, g.cols), at(y, g.rows), s];
  showCursor(g);
}

function togglePin() {
  const g = grid(), hit = samePin(cursor, g);
  pins = pins.filter(p => { const [b] = pinnedBlocks([p], g.cols, g.rows); return !b || !overlaps(b, cursor); });
  if (!hit) pins.push({ u: (cursor[0] + cursor[2] / 2) / g.cols, v: (cursor[1] + cursor[2] / 2) / g.rows, s: cursor[2] });
  update(job ?? prev);
}

// ---------- export ----------

async function save() {
  const j = job, { g } = j, now = look();
  saving = true; buttons();
  let canvas;
  try {
    let ctx;
    try {
      [canvas, ctx] = makeCanvas(g.W, g.H);
      // Oversized canvases fail silently: the far corner then stays empty.
      if (ctx.getImageData(g.W - 1, g.H - 1, 1, 1).data[0] !== 255) throw 0;
    } catch { throw { say: ['tooBig', { size: `${g.W} × ${g.H}` }] }; }
    const base = Math.max(g.W / g.cols, g.H / g.rows) * tiltScale(now.tilt, g.aspect, 1);
    for (let i = 0; i < j.photos.length; i++) {
      if (!j.cells[i].length) continue;
      const p = j.photos[i], big = base * j.cells[i].reduce((m, b) => Math.max(m, g.blocks[b][2]), 1) > CACHE;
      const bmp = await (big ? p.file.open().then(b => createImageBitmap(b)).catch(() => createImageBitmap(p.blob)) : createImageBitmap(p.blob));
      paintPhoto(ctx, j, i, bmp, bmp.width, bmp.height, g.W, g.H, now); bmp.close();
      if (i % 10 === 0) { say('computing', { p: pct.format(i / j.photos.length) }); await new Promise(r => setTimeout(r)); }
    }
    say('writing');
    const raw = await toJpeg(canvas, 0.92).catch(() => { throw { say: ['jpegBad'] }; });
    const { header, skip } = jpegDpiHeader(new Uint8Array(await raw.slice(0, 20).arrayBuffer()), g.dpi);
    const blob = new Blob([header, raw.slice(skip)], { type: 'image/jpeg' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = `mosaik-${+g.w.toFixed(1)}x${+g.h.toFixed(1)}${g.unit}-${new Date().toTimeString().slice(0, 8).replaceAll(':', '')}.jpg`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    say('saved', { size: `${g.W} × ${g.H}`, mb: num.format(blob.size / 1e6) });
  } catch (e) { say(...(e?.say ?? ['saveBad'])); }
  if (canvas) canvas.width = canvas.height = 0; // free the memory now, not at GC
  saving = false; buttons();
}

// ---------- wiring ----------

let status = [];
const say = (...message) => { status = message; $('status').textContent = message.length ? t(...message) : ''; };
const buttons = () => {
  document.body.dataset.next = !main ? 'main' : !photos.length ? 'photos' : 'save'; // gold marks the next step
  $('save').disabled = !job || saving; $('shuffle').disabled = !main || !photos.length;
};

$('panel').addEventListener('submit', e => e.preventDefault());
$('panel').addEventListener('input', e => {
  if (e.target.type === 'file' || e.target.id === 'lang') return;
  if (e.target.name === 'brush') { cursor = null; return showPins(grid()); }
  if (['bright', 'colour', 'tilt'].includes(e.target.id)) repaint(); else update();
});
$('mainFile').onchange = e => { setMain(e.target.files[0]); e.target.value = ''; };
$('libFiles').onchange = e => { addPhotos(e.target.files); e.target.value = ''; };
$('clear').onclick = () => { if (confirm(t('clearAsk'))) { photos = []; dupes = []; showLibrary(); } };
$('shuffle').onclick = () => { seed++; update(); };
$('save').onclick = save;
$('guideOpen').onclick = () => $('guide').showModal();
$('guide').onclick = e => { if (e.target === $('guide')) $('guide').close(); }; // click on the backdrop
const toggleZoom = $('zoom').onclick = () => {
  const on = $('stage').classList.toggle('zoomed'); $('zoom').ariaPressed = on; $('zoom').textContent = t(on ? 'zoomOut' : 'zoomIn');
};
$('preview').onclick = e => { if (!brush()) return main || photos.length ? toggleZoom() : $('mainFile').click(); aim(e); togglePin(); };
$('preview').onpointermove = e => { if (brush() && e.pointerType !== 'touch') aim(e); };
$('preview').onpointerleave = () => { cursor = null; showCursor(); };
$('preview').onkeydown = e => {
  const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], Enter: [0, 0], ' ': [0, 0] }[e.key];
  if (!brush() || !step) return;
  e.preventDefault();
  const g = grid(), s = Math.min(brush(), g.cols, g.rows), [x, y] = cursor ?? [Math.floor((g.cols - s) / 2), Math.floor((g.rows - s) / 2)];
  const had = cursor, to = (v, n) => Math.min(n - s, Math.max(0, v));
  cursor = [to(x + step[0], g.cols), to(y + step[1], g.rows), s]; showCursor(g);
  if (had && !step[0] && !step[1]) togglePin();
};
$('unpin').onclick = () => { pins = []; update(job ?? prev); };
for (const [id, take] of [['mainDrop', f => setMain(f[0])], ['stage', f => setMain(f[0])], ['library', addPhotos]]) {
  const el = $(id);
  el.addEventListener('dragover', () => el.classList.add('over'));
  el.addEventListener('dragleave', () => el.classList.remove('over'));
  el.addEventListener('drop', e => { el.classList.remove('over'); take(e.dataTransfer.files); });
}
for (const t of ['dragover', 'drop']) addEventListener(t, e => e.preventDefault()); // a missed drop must not navigate away
addEventListener('beforeunload', e => { if (photos.length) e.preventDefault(); });

// ---------- language ----------

function relabel() { // texts only, the mosaic stays as it is
  $('flag').textContent = FLAGS[$('lang').value];
  for (const el of document.querySelectorAll('[data-t]')) rich(el, t(el.dataset.t));
  for (const el of document.querySelectorAll('[data-aria]')) el.ariaLabel = t(el.dataset.aria);
  for (const o of $('aspect').options) { const [key, ratio] = o.dataset.shape.split(' '); o.textContent = `${t(key)} ${iso(ratio)}`; }
  $('zoom').textContent = t($('stage').classList.contains('zoomed') ? 'zoomOut' : 'zoomIn');
  fillFormats(); showMainLabel(); renderLibrary(); layout(); say(...status);
  if (shown) describe(shown);
}

$('lang').append(...Object.entries(LANGS).map(([code, name]) => { const o = new Option(name, code); o.lang = code; return o; }));
$('lang').onchange = async () => { if (await setLang($('lang').value)) relabel(); };
$('lang').value = await startLang();
relabel();
showLibrary();
