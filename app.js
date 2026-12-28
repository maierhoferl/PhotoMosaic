import { cellRect, wordBlocks, paintPhoto, trace, traceSub, splitBlocks, cropsOf, aimAt, detailProfile, boostDetail, shrinkMeans, tiltScale, pinnedBlocks, placePins, releasePin, rankPhotos, rng, tiltOf, correction, overlaps, SUB, FEAT, coverCrop, gridFor, boxMeans, layoutBlocks, blockFeatures, meanRGB, fingerprint, isDuplicate, jpegDpiHeader, pngDpiChunk } from './core.js?v=2fe58ef6';
import { listZipImages } from './zip.js?v=2fe58ef6';
import { findFaces } from './faces.js?v=2fe58ef6';
import { openImage } from './heic.js?v=2fe58ef6';
import { FONTS, coverAround, drawTexts, drawWord, hitsText, measureText, wordAspect } from './text.js?v=2fe58ef6';
import { a4Sheets, buildPdf, onePage } from './pdf.js?v=2fe58ef6';
import { photoSide, viewerPage } from './viewer.js?v=2fe58ef6';
import { paintStones } from './stones.js?v=2fe58ef6';
import { HALO, eyeColor } from './eye.js?v=2fe58ef6';
import { openGuide } from './guide.js?v=2fe58ef6';
import { readState, readStoredPhoto, writeSession, forgetSession } from './store.js?v=2fe58ef6';
import { LANGS, FLAGS, RTL, setLang, startLang, pageOf, t, iso, rich, num, pct } from './i18n.js?v=2fe58ef6';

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

let main = null;      // { canvas, data, name, blob? }
let photos = [];      // { id, file: { name, open() }, blob, mini, w, h, fp }
let dupes = [];
let job = null;       // last finished match, everything needed to paint it
let crop = { x: 0.5, y: 0.5 }; // centre of the part of the main picture in use, the zoom is in its slider
let pins = [];        // hand-placed blocks and kept photos { u, v, s, photo?, auto? }, see placePins
let areas = [];       // marked faces and details { x, y, rx, ry }, as fractions of the main picture
let texts = [];       // text boxes, see text.js
let picked = null;    // the text box being edited
let prev = null;      // match whose photos stay put while only pins change
let loose = new Set(); // blocks of prev that get a new photo all the same
let demo = null;      // stones shown while there is no main picture yet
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
const encode = (c, type, q) => new Promise((ok, fail) => c.toBlob(b => b?.type === type ? ok(b) : fail(new Error('encode')), type, q));
const toJpeg = (c, q) => encode(c, 'image/jpeg', q);

async function setMain(file) {
  if (!file) return;
  try {
    const bmp = await openImage(file);
    const canvas = scaled(bmp, bmp.width, bmp.height, Math.min(1, MAIN / Math.max(bmp.width, bmp.height)));
    bmp.close();
    const look = scaled(canvas, canvas.width, canvas.height, Math.min(1, 256 / Math.max(canvas.width, canvas.height)));
    const faces = await findFaces(pixels(look), look.width, look.height).catch(() => []);
    main = { canvas, data: pixels(canvas), name: file.name, faces: faces.map(([l, t, r, b]) => ({ x: (l + r) / 2, y: (t + b) / 2, rx: (r - l) / 2, ry: (b - t) / 2 })) };
  } catch { badMain = [file.name]; showWarning(); return say('mainBad', { name: file.name }); }
  badMain = []; showWarning();
  const t = $('mainThumb'), s = 180 / Math.max(main.canvas.width, main.canvas.height), small = scaled(main.canvas, main.canvas.width, main.canvas.height, s);
  t.width = small.width; t.height = small.height; t.getContext('2d').drawImage(small, 0, 0); t.hidden = false;
  const v = $('cropView'), big = scaled(main.canvas, main.canvas.width, main.canvas.height, 588 / Math.max(main.canvas.width, main.canvas.height));
  v.width = big.width; v.height = big.height; v.getContext('2d').drawImage(big, 0, 0);
  crop = { x: 0.5, y: 0.5 }; $('cropZoom').value = 100; areas = [];
  showMainLabel(); say(); update();
}

// ---------- crop ----------

const mainCrop = g => coverCrop(main.canvas.width, main.canvas.height, g.W / g.H, crop.x, crop.y, $('cropZoom').value / 100);

const placeFrame = (frame, s, w, h) => Object.assign(frame.style, { left: `${100 * s.x / w}%`, top: `${100 * s.y / h}%`, width: `${100 * s.w / w}%`, height: `${100 * s.h / h}%` });

function showCrop(g) {
  $('cropSet').hidden = !main || word();
  if (!main || word()) return;
  const { width: w, height: h } = main.canvas;
  placeFrame($('cropFrame'), mainCrop(g), w, h);
  $('cropReset').disabled = crop.x === 0.5 && crop.y === 0.5 && +$('cropZoom').value === 100;
}

function moveCrop(dx, dy) { // from where the frame is seen, not from a centre beyond its reach
  crop = shifted(mainCrop(output()), main.canvas.width, main.canvas.height, dx, dy);
  update();
}

/** The new centre when crop s of a w x h picture moves by fractions of the picture, but not beyond its edge. */
function shifted(s, w, h, dx, dy) {
  const to = (at, part, by) => Math.min(1 - part / 2, Math.max(part / 2, at + part / 2 + by));
  return { x: to(s.x / w, s.w / w, dx), y: to(s.y / h, s.h / h, dy) };
}

/** Pointer and arrow keys on the frame in a box. move gets the way as fractions of the box. */
function dragFrame(box, frame, move) {
  let grip = null; // last pointer position while the frame is dragged
  box.onpointerdown = e => {
    if (!e.isPrimary || e.button) return;
    e.preventDefault(); frame.focus({ preventScroll: true });
    grip = [e.clientX, e.clientY]; box.setPointerCapture(e.pointerId);
  };
  box.onpointermove = e => {
    if (!grip || !e.isPrimary) return;
    const r = box.getBoundingClientRect(), [x, y] = grip;
    grip = [e.clientX, e.clientY]; move((e.clientX - x) / r.width, (e.clientY - y) / r.height);
  };
  box.onpointerup = box.onpointercancel = e => { if (e.isPrimary) grip = null; };
  frame.onkeydown = e => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!step) return;
    e.preventDefault(); const by = e.shiftKey ? 0.05 : 0.01;
    move(step[0] * by, step[1] * by);
  };
}
dragFrame($('cropBox'), $('cropFrame'), moveCrop);
$('cropReset').onclick = () => { crop = { x: 0.5, y: 0.5 }; $('cropZoom').value = 100; update(); };

// ---------- crop of single photos ----------

/** Centre of a photo's crop: set by hand, else on its faces or details, else undefined for the middle. */
const aimOf = (p, aspect) => p.at ?? ($('center').checked ? aimAt(p.focus, p.w, p.h, aspect) : undefined);

/** The square thumbnail in the list shows the same part. */
function placeThumb(p) {
  const at = aimOf(p, 1), s = coverCrop(p.w, p.h, 1, at?.x, at?.y), to = (from, room) => room > 0 ? 100 * from / room : 50;
  p.mini.style.objectPosition = `${to(s.x, p.w - s.w)}% ${to(s.y, p.h - s.h)}%`;
}

function openPhotoCrop(p) {
  const url = URL.createObjectURL(p.blob), aspect = grid().aspect;
  const now = () => { const at = aimOf(p, aspect); return coverCrop(p.w, p.h, aspect, at?.x, at?.y); };
  const show = () => { placeFrame($('photoFrame'), now(), p.w, p.h); $('photoReset').disabled = !p.at; };
  const set = at => { p.at = at; show(); placeThumb(p); update(job ?? prev); }; // every photo stays in its tiles
  dragFrame($('photoCrop'), $('photoFrame'), (dx, dy) => set(shifted(now(), p.w, p.h, dx, dy)));
  $('photoReset').onclick = () => { set(undefined); $('photoFrame').focus(); };
  $('photoTitle').textContent = t('shift', { name: iso(p.file.name) }); $('photoView').src = url;
  $('photoBox').onclose = () => URL.revokeObjectURL(url);
  show(); $('photoBox').showModal();
}
$('photoClose').onclick = () => $('photoBox').close();

function showMainLabel() {
  if (main) $('mainLabel').textContent = t('mainSwap', { name: main.name });
  else { rich($('mainLabel'), t('mainPick')); $('mainLabel').append(document.createElement('br'), t('mainDrop')); }
}

async function readPhoto(file) {
  const bmp = await openImage(await file.open()), { width: w, height: h } = bmp, short = Math.min(w, h);
  const mid = scaled(bmp, w, h, Math.min(1, CACHE / short)); bmp.close();
  const mini = scaled(mid, mid.width, mid.height, Math.min(1, MINI / Math.min(mid.width, mid.height)));
  const look = scaled(mid, mid.width, mid.height, Math.min(1, 256 / Math.max(mid.width, mid.height)));
  const focus = { faces: await findFaces(pixels(look), look.width, look.height), ...detailProfile(pixels(mini), mini.width, mini.height) };
  return { id: `${Date.now()}-${Math.random()}`, file, w, h, mini, focus, blob: await toJpeg(mid, 0.9), fp: { ...fingerprint(pixels(mini), mini.width, mini.height), aspect: w / h } };
}

function setImporting(on) {
  importing = on; $('libFiles').disabled = $('clear').disabled = $('keep').disabled = on;
  $('progress').hidden = !on; $('progress').removeAttribute('value');
}

/** Runs work(item, index) for the whole list, four at a time, and moves the progress bar. */
async function eachPhoto(list, work) {
  const bar = $('progress'); bar.max = list.length || 1; bar.value = 0;
  let next = 0;
  const run = async () => { while (next < list.length) { const i = next++; await work(list[i], i); bar.value++; } };
  await Promise.all([run(), run(), run(), run()]);
}

async function addPhotos(files) {
  const picked = [...files];
  if (!picked.length || importing) return;
  setImporting(true);
  const notes = []; files = [];
  for (const f of picked) {
    if (!/\.zip$/i.test(f.name)) { files.push({ name: f.name, open: async () => f }); continue; }
    try {
      const found = await listZipImages(f);
      for (const image of found) files.push(image);
      if (!found.length) notes.push(['zipEmpty', { name: f.name }]);
    } catch { notes.push(['zipBad', { name: f.name }]); }
  }
  const bad = [];
  await eachPhoto(files, async file => {
    try {
      const p = await readPhoto(file), i = photos.findIndex(q => isDuplicate(p.fp, q.fp));
      if (i >= 0) { // keep the sharper copy
        const better = p.w * p.h > photos[i].w * photos[i].h;
        dupes.push(better ? photos[i] : p);
        if (better) { for (const pin of pins) if (pin.photo === photos[i].id) pin.photo = p.id; p.at = photos[i].at; photos[i] = p; }
      } else photos.push(p);
    } catch { bad.push(file.name); }
  });
  setImporting(false);
  badPhotos = bad; showWarning();
  showLibrary(notes);
}

let badMain = [], badPhotos = []; // names of files the browser could not open

function showWarning() {
  const names = [...badMain, ...badPhotos];
  $('warnTitle').textContent = t('unreadable', { n: num.format(names.length) });
  $('warnNames').textContent = names.map(iso).join(', ');
  $('warn').hidden = !names.length;
  if (names.length) $('warn').scrollIntoView({ block: 'nearest' });
}

let libNotes = [];

function showLibrary(notes = []) {
  const ids = new Set(photos.map(p => p.id));
  pins = pins.flatMap(p => ids.has(p.photo) ? [p] : releasePin(p)); // a removed photo can't stay in its tile
  libNotes = notes; renderLibrary(); update();
}

function renderLibrary() {
  const removed = t('dupes', { n: dupes.length });
  $('dupes').firstElementChild.textContent = removed;
  $('libInfo').textContent = [photos.length ? t('count', { n: photos.length }) : t('noPhotos'), dupes.length && removed, ...libNotes.map(n => t(...n))].filter(Boolean).join('  ');
  $('clear').hidden = !photos.length;
  $('thumbs').replaceChildren(...photos.map(p => {
    const d = document.createElement('div'), b = document.createElement('button'), open = document.createElement('button');
    open.type = 'button'; open.ariaLabel = open.title = t('shift', { name: p.file.name }); open.append(p.mini); placeThumb(p); open.onclick = () => openPhotoCrop(p);
    b.type = 'button'; b.textContent = '×'; b.ariaLabel = b.title = t('remove', { name: p.file.name });
    b.onclick = () => { photos = photos.filter(q => q !== p); showLibrary(); };
    b.className = 'remove'; d.append(open, b); return d;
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
  const f = $('format').value, mainAspect = word() ? wordAspect($('textLayer').getContext('2d'), wordNow()) : main ? main.canvas.width / main.canvas.height : 4 / 3;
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

const limits = () => ({ gap: +$('gap').value < 0 ? null : +$('gap').value, max: +$('max').value || null });
const blockSizes = () => [...document.querySelectorAll('[name=size]:checked')].map(c => +c.value);

const stone = () => $('mosaic').value === 'stone'; // coloured stones instead of photos
const word = () => $('mosaic').value === 'word';   // letters made of photos on a plain background, no main picture
const wordNow = () => ({ text: $('word').value, font: $('wordFont').value, whole: $('wordWhole').checked });
const boxes = () => word() ? [] : texts;           // text boxes belong to the two kinds with a main picture

let shown = null; // grid described below the settings

function describe(g) {
  shown = g;
  const size = s => measure(g.w / g.cols * s, g.h / g.rows * s, g.unit), [low, top] = g.blocks.reduce(([l, m], b) => [Math.min(l, b[2]), Math.max(m, b[2])], [1, 1]);
  $('tileInfo').textContent = t(top > low ? 'infoRange' : 'infoEach', { n: num.format(g.blocks.length), a: size(low), b: size(top) });
  const { max } = limits(), need = Math.ceil(g.blocks.length / max);
  $('repeatInfo').hidden = !max || !photos.length || photos.length >= need;
  $('repeatInfo').textContent = t('needPhotos', { n: num.format(need) });
}

function grid() {
  if (stone()) { const o = output(); return { ...o, ...gridFor(o.W, o.H, Math.max(1, Math.min(+$('stones').value, Math.floor(o.W / 8))), 1) }; }
  const o = output(), cols = Math.max(1, Math.min(+$('cols').value, Math.floor(o.W / 8)));
  return { ...o, ...gridFor(o.W, o.H, cols, +$('aspect').value) };
}

/** Shows the settings of the chosen kind of mosaic and ends what only the other one knows. */
function showKind() {
  const on = stone(), html = $('kind').querySelector('[value=html]'), mode = $('mosaic').value;
  document.body.dataset.mosaic = mode; $('stoneSet').hidden = !on; $('wordSet').hidden = !word(); html.hidden = html.disabled = on;
  const card = document.querySelector(`#modes [value=${mode}]`), [like, turn] = word() ? ['fmtWord', 'orientWord'] : ['fmtMain', 'orientAuto'];
  $('modeName').textContent = card.querySelector('b').textContent;
  if ($('modeView').getAttribute('src') !== card.querySelector('img').getAttribute('src')) $('modeView').src = card.querySelector('img').getAttribute('src');
  $('format').options[0].textContent = t(like); $('orient').options[0].textContent = t(turn); $('wordWholeHint').hidden = !$('wordWhole').checked;
  if (!on) return;
  if ($('kind').value === 'html') $('kind').value = 'jpeg'; // it is there to look at single photos
  document.querySelector('[name=brush][value="0"]').checked = true; if (swapping) setSwapping(false);
}

function layout() {
  showKind();
  const g = grid(), o = g, f = $('format').value;
  $('customRow').hidden = f !== 'custom'; $('longRow').hidden = f !== 'main';
  $('orientRow').hidden = f === 'main' || f === 'custom'; $('dpiRow').hidden = o.unit !== 'cm';
  showCrop(g);
  $('shareRow').hidden = !blockSizes().length;
  const unit = o.unit === 'cm' ? t('cm') : o.unit;
  $('dimW').textContent = `${num.format(o.w)} ${unit}`; $('dimH').textContent = `${num.format(o.h)} ${unit}`;
  showPins(g); showAreas(g);
  for (const out of document.querySelectorAll('output')) {
    const id = out.htmlFor.value, input = $(id), v = +input.value;
    out.textContent = v < 1 && id === 'max' || v < 0 && id === 'gap' ? t('auto') : ['cols', 'gap', 'max', 'stones'].includes(id) ? num.format(v) : ['tilt', 'textAngle'].includes(id) ? iso(`${num.format(v)}°`) : pct.format(v / 100);
    input.ariaValueText = out.textContent;
  }
  return g;
}

// ---------- mosaic ----------

let worker = null;

function update(keepFrom = null) { // anything that changes which photo goes where
  prev = keepFrom; if (!prev) loose.clear(); remember();
  layout(); job = null; jobId++; buttons(); if (!saving) say();
  clearTimeout(timer); timer = setTimeout(match, 120);
}

/** The main picture in stones, or the eye while there is none. */
function matchStones(g) {
  const spots = !$('focusOn').checked ? [] : onSheetAreas(g, areas.length ? areas : main?.faces ?? []), div = spots.length ? fineness(g) : 1;
  const long = Math.min(MAIN, Math.max(900, 6 * div * Math.max(g.cols, g.rows))) / Math.max(g.W, g.H), [sheet, ctx] = makeCanvas(g.W * long, g.H * long), { width: w, height: h } = sheet;
  if (main) { const s = mainCrop(g); ctx.drawImage(main.canvas, s.x, s.y, s.w, s.h, 0, 0, w, h); }
  else for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) { ctx.fillStyle = `rgb(${eyeColor((x + 2) / w * 2 - 1, (y + 2 - h / 2) / w * 2, h / w, [0, 0], 0)})`; ctx.fillRect(x, y, 4, 4); }
  drawTexts(ctx, texts.filter(b => b.inside), w, h);
  const id = ++jobId;
  runWorker(id, { stones: { rgb: boostDetail(boxMeans(pixels(sheet), w, h, { x: 0, y: 0, w, h }, w, h), w, h), w, h, style: $('style').value, count: g.cols, joint: $('joint').value / 100, areas: spots, div, seed } }, ({ stones }) => {
    const done = { g, stones };
    if (main) job = done; else demo = done;
    $('stoneInfo').textContent = t('stoneInfo', { n: num.format(stones.start.length - 1) }); buttons(); repaint();
  });
}

/** Starts the worker on a task. An outdated run would only delay this one, so it ends. */
function runWorker(id, task, done) {
  worker?.terminate();
  worker = new Worker(new URL('worker.js?v=2fe58ef6', import.meta.url), { type: 'module' });
  worker.onerror = () => { $('busy').hidden = true; say('failed'); };
  worker.onmessage = ({ data: r }) => { if (r.id === id && id === jobId) done(r); };
  worker.postMessage({ id, ...task });
}

/** What the photos of a word are matched to: its tint, the same everywhere. */
function wordFeatures(blocks) {
  const c = $('wordColor').value, rgb = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  return Float32Array.from({ length: blocks.length * FEAT }, (_, i) => rgb[i % 3]);
}

/** How much of every tile the letters fill, 0 to 1. */
function wordCover(g, now) {
  const [c, ctx] = makeCanvas(g.cols * 8, g.rows * 8), { width: w, height: h } = c;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#fff';
  ctx.scale(w / g.W, h / g.H); drawWord(ctx, now, g.W, g.H);
  return boxMeans(pixels(c), w, h, { x: 0, y: 0, w, h }, g.cols, g.rows).filter((_, i) => i % 3 === 0).map(v => v / 255);
}

function match() {
  const g = layout(); demo = null;
  if (stone()) return matchStones(g);
  const sizes = blockSizes(), share = $('share').value / 100, all = placePins(pins, g.cols, g.rows), placed = all.filter(p => p.block[2] >= 1); // the others sit in split tiles
  const [pinned, locked] = [false, true].map(auto => placed.filter(p => !!p.pin.auto === auto).map(p => p.block));
  if (word()) {
    const now = wordNow();
    g.blocks = wordBlocks(wordCover(g, now), g.cols, g.rows, now.whole, sizes, share, seed, pinned, locked);
    describe(g); showPins(g);
    if (!photos.length || !g.blocks.length) { $('busy').hidden = true; return paintEmpty(g); }
    return matchPhotos(g, all, { word: now, cellFeat: wordFeatures(g.blocks), want: null, spots: [], div: 1 });
  }
  if (!main) { g.blocks = layoutBlocks(null, g.cols, g.rows, sizes, share, seed, pinned, locked); describe(g); return paintEmpty(g); }
  const { canvas: c, data } = main, inside = texts.filter(b => b.inside);
  const part = mainCrop(g);
  const spots = $('focusOn').checked ? onSheetAreas(g) : [], div = spots.length ? fineness(g) : 1;
  const sub = traceSub(g.cols, g.rows, div), fw = g.cols * sub, fh = g.rows * sub;
  let want; // the main picture on the fine grid it shows through on; matching uses the coarser SUB grid
  if (inside.length) { // the photos have to form the letters, so these become part of the main picture
    const [sheet, ctx] = makeCanvas(...(k => [g.W * k, g.H * k])(MAIN / Math.max(g.W, g.H))), { width: w, height: h } = sheet;
    ctx.drawImage(c, part.x, part.y, part.w, part.h, 0, 0, w, h); drawTexts(ctx, inside, w, h);
    want = boxMeans(pixels(sheet), w, h, { x: 0, y: 0, w, h }, fw, fh);
  } else want = boxMeans(data, c.width, c.height, part, fw, fh);
  want = boostDetail(want, fw, fh);
  const means = shrinkMeans(want, fw, fh, sub / SUB);
  g.blocks = splitBlocks(layoutBlocks(means, g.cols, g.rows, sizes, share, seed, pinned, locked), g.cols, g.rows, spots, div, [...pinned, ...locked]);
  describe(g); showPins(g);
  if (!photos.length) return paintEmpty(g);
  const cellFeat = blockFeatures(shrinkMeans(want, fw, fh, sub / SUB / div), g.cols, g.blocks, SUB * div);
  for (let k = sub; k % (2 * SUB) === 0 && k / 2 * Math.max(g.cols, g.rows) >= 400; k /= 2) want = shrinkMeans(want, g.cols * k, g.rows * k, 2); // finer is not seen, only slow
  matchPhotos(g, all, { cellFeat, want, spots, div });
}

/** Gives every block of g a photo. all: the placed pins. */
function matchPhotos(g, all, { cellFeat, want, spots, div, word = null }) {
  const photoFeat = new Float32Array(photos.length * FEAT);
  const aspect = Math.round(g.aspect * 20) / 20; // coarse steps, so the per-photo cache survives most grid changes
  photos.forEach((p, i) => {
    const at = aimOf(p, aspect), key = [aspect, at?.x, at?.y].join();
    if (p.key !== key) { p.key = key; p.feat = boxMeans(pixels(p.mini), p.mini.width, p.mini.height, coverCrop(p.mini.width, p.mini.height, aspect, at?.x, at?.y), SUB, SUB); }
    photoFeat.set(p.feat, i * FEAT);
  });
  const old = new Map(), index = new Map(photos.map((p, i) => [p.id, i]));
  prev?.cells.forEach((list, p) => list.forEach(i => old.set(prev.g.blocks[i].join(), p)));
  for (const b of loose) old.delete(b);
  for (const { block, pin } of all) if (index.has(pin.photo)) old.set(block.join(), index.get(pin.photo));
  const keep = old.size ? Int32Array.from(g.blocks, b => old.get(b.join()) ?? -1) : null;
  const pending = { g, seed, photos: [...photos], at: photos.map(p => aimOf(p, g.aspect)), whole: photos.map(p => !!p.at || $('center').checked && p.focus.faces.length > 0), want, spots, cellFeat, photoFeat, word }, id = ++jobId, limit = limits();
  if (word) limit.max ??= Math.ceil(g.blocks.length / photos.length); // all tiles want the same colour, so without a limit a few photos would win
  runWorker(id, { cellFeat, photoFeat, cols: g.cols * div, rows: g.rows * div, blocks: g.blocks.map(b => b.map(v => v * div)), seed, keep, limits: { ...limit, unit: div } }, r => {
    pending.cells = photos.map(() => []);
    r.assign.forEach((p, i) => pending.cells[p].push(i));
    pending.means = photos.map((_, i) => meanRGB(photoFeat, i));
    pending.zoom = div > 1 ? tightCrops(pending) : null;
    job = pending; loose.clear(); buttons(); repaint();
  });
}

/** For every split tile the part of its photo that looks most like the main picture there. Faces and crops set by hand stay whole. */
function tightCrops({ g, photos, at, whole, cells, cellFeat }) {
  const zoom = [];
  cells.forEach((list, p) => {
    const small = list.filter(i => g.blocks[i][2] < 1); if (!small.length || whole[p]) return;
    const { mini } = photos[p], { width: w, height: h } = mini, data = pixels(mini), crops = cropsOf(w, h, g.aspect, at[p]), feat = new Float32Array(crops.length * FEAT);
    crops.forEach((c, k) => feat.set(boxMeans(data, w, h, c, SUB, SUB), k * FEAT));
    for (const i of small) {
      const [k] = rankPhotos(cellFeat, feat, i), c = crops[k];
      if (k) zoom[i] = { x: c.x / w, y: c.y / h, w: c.w / w, h: c.h / h, mean: meanRGB(feat, k) };
    }
  });
  return zoom;
}

const look = () => {
  const part = id => $(id).value / 100, tilt = $('tilt').value * Math.PI / 180;
  if (word()) return { bright: part('wordTint'), colour: part('wordTint'), through: 0, faces: 0, tilt, back: $('wordBack').value };
  return { bright: part('bright'), colour: part('colour'), through: part('through'), faces: part('focusThrough'), tilt, dye: part('dye') };
};
const fillSheet = (ctx, color) => { ctx.fillStyle = color; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height); };

function previewContext(g) {
  const c = $('preview'), s = Math.min(1, PREVIEW / Math.max(g.W, g.H));
  c.width = Math.round(g.W * s); c.height = Math.round(g.H * s);
  const ctx = c.getContext('2d', { willReadFrequently: true, alpha: false });
  ctx.imageSmoothingQuality = 'high'; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  return ctx;
}

function repaint() { // sliders that only change the look: same photo in every tile
  layout(); cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => {
    const j = job ?? demo; if (!j) return;
    const ctx = previewContext(j.g), { width: W, height: H } = ctx.canvas, now = look();
    if (j.stones) { paintStones(ctx, j.stones, now.dye); return paintTexts(); }
    if (job.word) fillSheet(ctx, now.back);
    job.photos.forEach((p, i) => paintPhoto(ctx, job, i, p.mini, p.mini.width, p.mini.height, W, H, now));
    trace(ctx, job.g, job.want, now.through, job.spots, now.faces);
    if (job.word && !job.word.whole) coverAround(ctx, job.word, now.back);
    paintTexts();
  });
}

function paintEmpty(g) { // the sheet with its grid, filled with whatever is there already
  cancelAnimationFrame(frame);
  if (word()) return paintWord(g);
  if (!main && !photos.length) { paintEye(g); return paintTexts(); }
  const ctx = previewContext(g), { width: W, height: H } = ctx.canvas;
  if (main) { const s = mainCrop(g); ctx.drawImage(main.canvas, s.x, s.y, s.w, s.h, 0, 0, W, H); }
  photos.slice(0, g.blocks.length).forEach((p, i) => { const at = aimOf(p, g.aspect), s = coverCrop(p.mini.width, p.mini.height, g.aspect, at?.x, at?.y); ctx.drawImage(p.mini, s.x, s.y, s.w, s.h, ...cellRect(g, i, W, H)); });
  ctx.fillStyle = main ? '#ffffff80' : '#c4c4c4';
  g.blocks.forEach((_, i) => { const [x, y, w, h] = cellRect(g, i, W, H); ctx.fillRect(x, y, w, 2); ctx.fillRect(x, y, 2, h); });
  paintTexts();
}

/** The word in coloured tiles, until there are photos. */
function paintWord(g) {
  const ctx = previewContext(g), { width: W, height: H } = ctx.canvas, now = wordNow(), { back } = look(), gap = Math.max(1, Math.round(W / g.cols * 0.07)), rand = rng(1);
  fillSheet(ctx, back);
  g.blocks.forEach((_, i) => {
    const [x, y, w, h] = cellRect(g, i, W, H), shade = 0.86 + 0.24 * rand();
    ctx.fillStyle = `rgb(${HALO[Math.floor(rand() * 5)].map(v => Math.min(255, v * shade))})`; ctx.fillRect(x, y, w - gap, h - gap); // the first five stand out from a dark background
  });
  if (!now.whole) coverAround(ctx, now, back);
  paintTexts();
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
  if (main || photos.length || stone() || word() || !shown || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const r = $('preview').getBoundingClientRect(), to = (v, from, size) => Math.max(-1, Math.min(1, (v - from) / size * 2 - 1));
  gaze = [to(e.clientX, r.left, r.width), to(e.clientY, r.top, r.height)];
  cancelAnimationFrame(frame); frame = requestAnimationFrame(() => { if (!main && !photos.length && !stone() && !word()) paintEye(shown); });
};

// ---------- placing blocks by hand ----------

let cursor = null; // block under the pointer or keyboard cursor
const brush = () => +document.querySelector('[name=brush]:checked').value;
let swapping = false; // clicks on the preview pick a tile whose photo is to change
let marking = false;  // drags on the preview mark faces and details
const tiling = () => swapping || marking || brush() > 0; // clicks are about tiles, not about texts or zoom

function place(el, [x, y, s], g) {
  Object.assign(el.style, { left: `${100 * x / g.cols}%`, top: `${100 * y / g.rows}%`, width: `${100 * s / g.cols}%`, height: `${100 * s / g.rows}%` });
}

function showPins(g) {
  const on = tiling(), byHand = pins.filter(p => !p.auto).length, kept = pins.filter(p => p.photo).length;
  $('stage').classList.toggle('placing', on); $('preview').tabIndex = on || picked ? 0 : -1;
  const marked = on && !marking ? placePins(pins, g.cols, g.rows).filter(p => (!swapping || p.pin.photo) && (p.block[2] >= 1 && !word() || shown?.blocks.some(b => b.join() === p.block.join()))) : [];
  $('marks').replaceChildren(...marked.map(p => { const d = document.createElement('div'); place(d, p.block, g); return d; }));
  $('unpin').hidden = !byHand; $('unpin').textContent = t('unpin', { n: byHand });
  $('unlock').hidden = !kept; $('unlock').textContent = t('unlock', { n: kept });
  $('brushHint').hidden = !brush();
  if (!on || (cursor && (cursor[0] + cursor[2] > g.cols || cursor[1] + cursor[2] > g.rows))) cursor = null;
  showCursor(g);
}

const samePin = (b, g) => pinnedBlocks(pins, g.cols, g.rows).find(p => p.join() === b.join());

function showCursor(g) {
  $('ghost').hidden = !cursor;
  if (cursor) { place($('ghost'), cursor, g); $('ghost').classList.toggle('remove', !swapping && !!samePin(cursor, g)); }
}

function aim(e) { // block centred on the pointer, or the placed block of that size it points at
  const r = $('preview').getBoundingClientRect(), g = grid(), s = Math.min(brush(), g.cols, g.rows);
  const x = (e.clientX - r.left) / r.width * g.cols, y = (e.clientY - r.top) / r.height * g.rows;
  if (swapping) { cursor = tileAt(x, y); return showCursor(g); }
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

// ---------- faces and details ----------

/** How far tiles are split in the marked areas. Less where they would get finer than the picture shows or than 8 pixels. */
function fineness(g) {
  let div = +document.querySelector('[name=fine]:checked').value;
  if (Math.max(g.cols, g.rows) * div > 400) div = 2;
  while (div > 1 && Math.min(g.W / g.cols, g.H / g.rows) / div < 8) div /= 2;
  return div;
}

/** Areas belong to the main picture, so they follow the face when crop or format change. */
function onSheetAreas(g, list = areas) {
  const { width: w, height: h } = main?.canvas ?? {}, s = main && mainCrop(g);
  return main ? list.map(a => ({ x: (a.x * w - s.x) / s.w, y: (a.y * h - s.y) / s.h, rx: a.rx * w / s.w, ry: a.ry * h / s.h })) : [];
}
function toPicture(a) {
  const { width: w, height: h } = main.canvas, s = mainCrop(grid());
  return { x: (a.x * s.w + s.x) / w, y: (a.y * s.h + s.y) / h, rx: a.rx * s.w / w, ry: a.ry * s.h / h };
}

function showAreas(g) {
  $('focusEdit').hidden = !$('focusOn').checked; $('focusHint').hidden = !marking;
  $('focusDrop').hidden = !areas.length; $('focusDrop').textContent = t('focusDrop', { n: areas.length });
  $('areas').replaceChildren(...marking ? onSheetAreas(g).map(a => {
    const d = document.createElement('div');
    Object.assign(d.style, { left: `${100 * (a.x - a.rx)}%`, top: `${100 * (a.y - a.ry)}%`, width: `${200 * a.rx}%`, height: `${200 * a.ry}%` }); return d;
  }) : []);
}

function setMarking(on) {
  if (on) { if (swapping) setSwapping(false); document.querySelector('[name=brush][value="0"]').checked = true; picked = null; showTexts(); }
  marking = on; cursor = null; $('focusMark').ariaPressed = on; $('stage').classList.toggle('marking', on);
  const g = grid(); showPins(g); showAreas(g); paintTexts();
}

const newArea = (x, y) => { const g = grid(); return toPicture({ x, y, rx: 0.12 * Math.min(1, g.H / g.W), ry: 0.16 * Math.min(1, g.W / g.H) }); }; // the shape of a face
const areasChanged = () => update(job ?? prev); // photos outside stay where they are

let oval = null; // { x, y, before, hit, dx, dy, moved } while an area is drawn or moved
$('preview').addEventListener('pointerdown', e => {
  if (!marking || !e.isPrimary || e.button) return;
  const [x, y] = onSheet(e), g = grid(), on = onSheetAreas(g), i = on.findLastIndex(a => Math.hypot((x - a.x) / a.rx, (y - a.y) / a.ry) < 1);
  oval = { x, y, px: e.clientX, py: e.clientY, before: [...areas], hit: on[i], moved: false };
  if (i >= 0) areas.push(...areas.splice(i, 1)); // the one in hand is the last, the keyboard goes on with it
  $('preview').setPointerCapture(e.pointerId);
});
$('preview').addEventListener('pointermove', e => {
  if (!oval || !e.isPrimary) return;
  if (!oval.moved && Math.hypot(e.clientX - oval.px, e.clientY - oval.py) < 6) return; // a click is never quite still
  const [x, y] = onSheet(e), { hit } = oval;
  if (hit) areas[areas.length - 1] = toPicture({ ...hit, x: hit.x + x - oval.x, y: hit.y + y - oval.y });
  else {
    if (oval.moved) areas.pop();
    areas.push(toPicture({ x: (x + oval.x) / 2, y: (y + oval.y) / 2, rx: Math.max(0.005, Math.abs(x - oval.x) / 2), ry: Math.max(0.005, Math.abs(y - oval.y) / 2) }));
  }
  oval.moved = true; showAreas(grid());
});
$('preview').addEventListener('pointerup', e => {
  if (!oval || !e.isPrimary) return;
  const { hit, moved, x, y } = oval; oval = null;
  if (!moved) { if (hit) areas.pop(); else areas.push(newArea(x, y)); }
  areasChanged();
});
$('preview').addEventListener('pointercancel', e => { if (oval && e.isPrimary) { areas = oval.before; oval = null; showAreas(grid()); } });

function markByKey(e) {
  const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], grow = { '+': 1.1, '=': 1.1, '-': 1 / 1.1 }[e.key], a = areas.at(-1);
  if (e.key === 'Enter' || e.key === ' ') areas.push(newArea(0.5, 0.5));
  else if (!a || e.ctrlKey || e.metaKey || e.altKey) return;
  else if (step) { const by = e.shiftKey ? 0.05 : 0.01; a.x = Math.min(1, Math.max(0, a.x + step[0] * by)); a.y = Math.min(1, Math.max(0, a.y + step[1] * by)); }
  else if (grow) { a.rx = Math.min(1, Math.max(0.01, a.rx * grow)); a.ry = Math.min(1, Math.max(0.01, a.ry * grow)); }
  else if (e.key === 'Delete' || e.key === 'Backspace') areas.pop();
  else return;
  e.preventDefault(); areasChanged();
}
$('focusMark').onclick = () => setMarking(!marking);
$('focusDrop').onclick = () => { areas = []; areasChanged(); $('focusMark').focus(); };

// ---------- swapping photos ----------

const tileAt = (x, y) => job?.g.blocks.find(b => x >= b[0] && x < b[0] + b[2] && y >= b[1] && y < b[1] + b[2]) ?? null;

function setSwapping(on) {
  if (marking) setMarking(false);
  swapping = on; cursor = null; $('swap').ariaPressed = on;
  if (on) { document.querySelector('[name=brush][value="0"]').checked = true; picked = null; showTexts(); }
  showPins(grid()); paintTexts();
}

/** Puts a photo into a tile for good, or with null leaves the choice to the program again. */
function setPhoto(block, id) {
  const g = job.g, [x, y, s] = block, at = p => pinnedBlocks([p], g.cols, g.rows)[0];
  const here = pins.findLast(p => at(p)?.join() === block.join()), spot = { u: (x + s / 2) / g.cols, v: (y + s / 2) / g.rows, s };
  pins = pins.filter(p => { const b = at(p); return !b || !overlaps(b, block); });
  if (id) pins.push({ ...spot, photo: id, ...(here && !here.auto ? {} : { auto: true }) });
  else { loose.add(block.join()); if (here) pins.push(...releasePin(here)); }
  update(job);
}

function openSwap() {
  if (!cursor || !job) return;
  const j = job, block = cursor, i = j.g.blocks.findIndex(b => b.join() === block.join());
  if (i < 0) return;
  const now = j.photos[j.cells.findIndex(list => list.includes(i))], kept = pinIn(block, j.g)?.photo === now.id;
  const url = URL.createObjectURL(now.blob), list = $('swapList'), ranked = rankPhotos(j.cellFeat, j.photoFeat, i).map(p => j.photos[p]).filter(p => p !== now);
  const choose = id => { $('swapBox').close(); setPhoto(block, id); };
  $('swapNow').src = url; $('swapNow').alt = now.file.name;
  $('swapKeep').hidden = kept; $('swapAuto').hidden = !kept;
  $('swapKeep').onclick = () => choose(now.id); $('swapAuto').onclick = () => choose(null);
  $('swapCrop').onclick = () => { $('swapBox').close(); openPhotoCrop(now); };
  const more = () => { // a few rows at a time, a library can hold thousands
    while (ranked.length && list.scrollHeight < list.scrollTop + list.clientHeight + 400) list.append(...ranked.splice(0, 40).map(p => {
      const b = document.createElement('button'), c = document.createElement('canvas');
      c.width = p.mini.width; c.height = p.mini.height; c.getContext('2d').drawImage(p.mini, 0, 0);
      b.type = 'button'; b.ariaLabel = b.title = p.file.name; b.append(c); b.onclick = () => choose(p.id); return b;
    }));
  };
  list.replaceChildren(); list.onscroll = more;
  $('swapBox').onclose = () => { URL.revokeObjectURL(url); list.replaceChildren(); $('preview').focus({ preventScroll: true }); };
  $('swapBox').showModal(); list.scrollTop = 0; more();
}
const pinIn = (block, g) => placePins(pins, g.cols, g.rows).find(p => p.block.join() === block.join())?.pin;

// ---------- text ----------

let drag = null;      // { box, dx, dy, moved } while a text box follows the pointer
let pressed = false;  // the last press on the preview was about text, so its click must not zoom

/** Texts lie on a canvas of their own above the preview, so moving one never repaints the tiles. */
function paintTexts() {
  const { width: W, height: H } = $('preview'), c = $('textLayer');
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  const ctx = c.getContext('2d'); ctx.clearRect(0, 0, W, H);
  // Text in the mosaic only shows here until the photos form it.
  drawTexts(ctx, boxes().filter(b => !b.inside || !job || drag?.box === b), W, H);
  $('textFrame').hidden = !picked || tiling();
  if (!picked) return;
  const m = measureText(ctx, picked, W, H);
  Object.assign($('textFrame').style, { left: `${100 * (m.x - m.w / 2) / W}%`, top: `${100 * (m.y - m.h / 2) / H}%`, width: `${100 * m.w / W}%`, height: `${100 * m.h / H}%`, transform: `rotate(${m.angle}rad)` });
}

/** After a change to a box: inside is whether it is, or just was, part of the mosaic. */
function textChanged(inside) {
  if (inside) return update();
  remember(); layout(); paintTexts();
}

/** Brings the settings in line with the texts and the picked one. */
function showTexts() {
  $('textPick').replaceChildren(new Option('–', -1), ...texts.map((b, i) => new Option(b.text.trim().split('\n')[0] || '…', i)));
  $('textPick').value = texts.indexOf(picked);
  $('textPickRow').hidden = !texts.length; $('textEdit').hidden = !picked;
  $('textInside').hidden = !picked?.inside;
  if (!picked) return;
  if ($('textValue').value !== picked.text) $('textValue').value = picked.text; // assigning moves the caret
  $('textFont').value = picked.font; $('textColor').value = picked.color; $('textSize').value = picked.size; $('textAngle').value = picked.angle;
  for (const r of document.querySelectorAll('[name=textMode]')) r.checked = (r.value === 'in') === picked.inside;
}

function pickText(box) { picked = box; showTexts(); layout(); paintTexts(); }

function editText(target) {
  if (target.id === 'textPick') return pickText(texts[target.value] ?? null);
  const was = picked.inside;
  Object.assign(picked, {
    text: $('textValue').value, font: $('textFont').value, color: $('textColor').value, size: +$('textSize').value, angle: +$('textAngle').value,
    inside: document.querySelector('[name=textMode]:checked').value === 'in',
  });
  showTexts(); textChanged(was || picked.inside);
}

$('textAdd').onclick = () => {
  const box = { text: t('text'), font: 'sans', color: '#ffffff', size: 14, angle: 0, inside: false, x: 0.5, y: 0.5 + 0.12 * (texts.length % 4) };
  document.querySelector('[name=brush][value="0"]').checked = true; if (swapping) setSwapping(false); if (marking) setMarking(false); // all would take the clicks
  texts.push(box); pickText(box); remember();
  $('textValue').focus(); $('textValue').select();
};
$('textDrop').onclick = () => {
  const { inside } = picked;
  texts = texts.filter(b => b !== picked); picked = null; showTexts(); textChanged(inside); $('textAdd').focus();
};

const onSheet = e => { const r = $('preview').getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
function textAt(e) { // the topmost one
  const { width: W, height: H } = $('preview'), ctx = $('textLayer').getContext('2d'), [x, y] = onSheet(e);
  return tiling() ? undefined : boxes().findLast(b => hitsText(measureText(ctx, b, W, H), x * W, y * H));
}
const moveText = (box, x, y) => { box.x = Math.min(1, Math.max(0, x)); box.y = Math.min(1, Math.max(0, y)); }; // the centre stays on the sheet

$('preview').addEventListener('pointerdown', e => {
  if (!e.isPrimary || e.button) return;
  const box = textAt(e), [x, y] = onSheet(e);
  pressed = !tiling() && !!(box || picked); // a click beside the text only ends editing
  if (!pressed) return;
  if (box !== picked) pickText(box ?? null);
  if (box) { drag = { box, dx: box.x - x, dy: box.y - y, moved: false }; $('preview').setPointerCapture(e.pointerId); }
});
$('preview').addEventListener('pointermove', e => {
  if (!e.isPrimary) return;
  if (!drag) { $('preview').style.cursor = textAt(e) ? 'move' : ''; return; }
  const [x, y] = onSheet(e);
  drag.moved = true; moveText(drag.box, x + drag.dx, y + drag.dy); paintTexts();
});
for (const end of ['pointerup', 'pointercancel']) $('preview').addEventListener(end, e => {
  if (!drag || !e.isPrimary) return;
  const { box, moved } = drag; drag = null;
  if (moved) textChanged(box.inside); else paintTexts();
});
$('preview').addEventListener('touchstart', e => { if (drag) e.preventDefault(); }, { passive: false }); // or the page scrolls instead

// ---------- export ----------

const KINDS = { // [name, file ending]
  jpeg: ['JPEG', '.jpg'], png: ['PNG', '.png'], webp: ['WebP', '.webp'], pdf: ['PDF', '.pdf'], sheets: ['PDF', '-A4.pdf'], html: ['HTML', '.html'],
};

/** The finished canvas as a file. All but WebP carry the print size. */
async function writeFile(canvas, kind, { W, H, dpi }) {
  if (kind === 'webp') return encode(canvas, 'image/webp', 0.9);
  if (kind === 'png') {
    const raw = await encode(canvas, 'image/png');
    return new Blob([raw.slice(0, 33), pngDpiChunk(dpi), raw.slice(33)], { type: 'image/png' });
  }
  const raw = await toJpeg(canvas, 0.92), { header, skip } = jpegDpiHeader(new Uint8Array(await raw.slice(0, 20).arrayBuffer()), dpi);
  const jpeg = new Blob([header, raw.slice(skip)], { type: 'image/jpeg' }), size = [W, H].map(v => v / dpi * 72);
  return kind === 'jpeg' ? jpeg : buildPdf(jpeg, W, H, kind === 'pdf' ? onePage(...size) : a4Sheets(...size));
}

const OVERVIEW = 4096; // longest side of the picture in the HTML file, what phones can still show

/** The zoomable file: overview canvas, the photos in use as data addresses by index, what trace() laid on top, texts. */
function writeViewer(canvas, j, pictures, layers, over, now) {
  const { width: W, height: H } = canvas, { cols, rows, aspect, blocks } = j.g, order = [], tiles = [];
  const css = (rgb, idle) => rgb.every(v => v === idle) ? 0 : `rgb(${rgb})`, round = v => Math.round(v * 1e4) / 1e4;
  j.cells.forEach((list, p) => {
    if (list.length) order.push(pictures[p]);
    const { w: pw, h: ph } = j.photos[p], at = j.at[p], c = at && coverCrop(pw, ph, aspect, at.x, at.y), usual = c && { x: c.x / pw, y: c.y / ph, w: c.w / pw, h: c.h / ph };
    for (const i of list) {
      const [x, y, s] = blocks[i], w = s * W / cols, h = s * H / rows, angle = now.tilt && now.tilt * tiltOf(blocks[i], j.seed);
      const z = j.zoom?.[i], part = z ?? usual, { mul, scr } = correction(z ? z.mean : j.means[p], meanRGB(j.cellFeat, i), now.bright, now.colour);
      tiles.push([...[x * W / cols, y * H / rows, w, h].map(round), order.length - 1, round(angle), round(tiltScale(angle, w, h)), css(mul, 255), css(scr, 0), ...part ? [[part.x, part.y, part.w, part.h].map(round)] : []]);
    }
  });
  let text = null;
  const around = j.word && !j.word.whole;
  if (over.length || around) {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    if (around) coverAround(c.getContext('2d'), j.word, now.back);
    drawTexts(c.getContext('2d'), over, W, H); text = c.toDataURL('image/png');
  }
  const words = { title: t('viewTitle'), hint: t('viewHint'), all: t('viewAll'), zoomIn: t('zoomIn'), zoomOut: t('zoomOut'), close: t('close') };
  const lang = document.documentElement.lang, base = canvas.toDataURL('image/jpeg', 0.9);
  if (!base.startsWith('data:image/jpeg')) throw new Error('encode');
  return viewerPage({ base, w: W, h: H, tile: W / cols, aspect, tiles, photos: order, text, layers: layers.map(([mode, c]) => [mode, c.toDataURL('image/png')]) }, words, lang, RTL.includes(lang) ? 'rtl' : 'ltr');
}

async function save() {
  const j = job, { g } = j, kind = $('kind').value, [name, ending] = KINDS[kind], now = look(), over = structuredClone(boxes().filter(b => !b.inside));
  saving = true; buttons();
  const zoomable = kind === 'html', k = zoomable ? Math.min(1, OVERVIEW / Math.max(g.W, g.H)) : 1, W = Math.round(g.W * k), H = Math.round(g.H * k);
  const side = j.stones ? 0 : photoSide(j.cells.filter(c => c.length).length), pictures = [];
  let canvas;
  try {
    let ctx;
    try {
      [canvas, ctx] = makeCanvas(W, H);
      // Oversized canvases fail silently: the far corner then stays empty.
      if (ctx.getImageData(W - 1, H - 1, 1, 1).data[0] !== 255) throw 0;
    } catch { throw { say: ['tooBig', { size: `${W} × ${H}` }] }; }
    const base = Math.max(W / g.cols, H / g.rows) * tiltScale(now.tilt, g.aspect, 1);
    if (j.word) fillSheet(ctx, now.back);
    if (j.stones) paintStones(ctx, j.stones, now.dye);
    else for (let i = 0; i < j.photos.length; i++) {
      if (!j.cells[i].length) continue;
      const p = j.photos[i], big = base * j.cells[i].reduce((m, b) => Math.max(m, g.blocks[b][2]), 1) > CACHE;
      const bmp = await (big ? p.file.open().then(openImage).catch(() => createImageBitmap(p.blob)) : createImageBitmap(p.blob));
      paintPhoto(ctx, j, i, bmp, bmp.width, bmp.height, W, H, now);
      if (zoomable) pictures[i] = scaled(bmp, bmp.width, bmp.height, Math.min(1, side / Math.min(bmp.width, bmp.height))).toDataURL('image/jpeg', 0.8);
      bmp.close();
      if (i % 10 === 0) { say('computing', { p: pct.format(i / j.photos.length) }); await new Promise(r => setTimeout(r)); }
    }
    const layers = j.stones ? [] : trace(ctx, g, j.want, now.through, j.spots, now.faces);
    if (j.word && !j.word.whole) coverAround(ctx, j.word, now.back);
    drawTexts(ctx, over, W, H);
    say('writing', { kind: name });
    const blob = await (async () => zoomable ? writeViewer(canvas, j, pictures, layers, over, now) : writeFile(canvas, kind, g))().catch(() => { throw { say: ['writeBad', { kind: name }] }; });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = `mosaik-${+g.w.toFixed(1)}x${+g.h.toFixed(1)}${g.unit}-${new Date().toTimeString().slice(0, 8).replaceAll(':', '')}${ending}`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    say('saved', { size: `${W} × ${H}`, mb: num.format(blob.size / 1e6) }); $('told').hidden = false;
  } catch (e) { say(...(e?.say ?? ['saveBad'])); }
  if (canvas) canvas.width = canvas.height = 0; // free the memory now, not at GC
  saving = false; buttons();
}

// ---------- keeping the session on this device ----------

let unsaved = true, keepTimer = 0, keepQueue = Promise.resolve(); // one storage job after the other, so a late write can't undo a deletion

const settings = () => [...$('panel').querySelectorAll('input:not([type=file], #keep, #textSet *), select:not(#lang, #textSet *), #word')];
const settingKey = el => el.id || el.name + el.value;

function remember() {
  unsaved = true; clearTimeout(keepTimer);
  if ($('keep').checked) keepTimer = setTimeout(() => { keepQueue = keepQueue.then(storeSession); }, 400);
}

async function storeSession() {
  if (!$('keep').checked) return;
  unsaved = false; // changes from here on set it again
  try {
    const now = main, all = [...photos, ...dupes].map(p => ({ id: p.id, name: p.file.name, blob: p.blob }));
    const state = {
      photos: photos.map(p => p.id), dupes: dupes.map(p => p.id), pins, seed, texts, crop, areas,
      aims: Object.fromEntries([...photos, ...dupes].filter(p => p.at).map(p => [p.id, p.at])),
      settings: Object.fromEntries(settings().map(el => [settingKey(el), /checkbox|radio/.test(el.type) ? el.checked : el.value])),
    };
    if (now) { now.blob ??= await toJpeg(now.canvas, 0.95); state.main = { name: now.name, bytes: await now.blob.arrayBuffer() }; }
    if (now || all.length) await writeSession(state, all); else await forgetSession();
  } catch { // storage full or blocked
    unsaved = true; $('keep').checked = false; say('keepBad');
    await forgetSession().catch(() => {});
  }
}

$('keep').onchange = () => {
  if ($('keep').checked) return remember();
  unsaved = true; clearTimeout(keepTimer);
  keepQueue = keepQueue.then(forgetSession).catch(() => say('saveBad'));
};

async function restoreSession(state) {
  setImporting(true); showStart(false);
  for (const el of settings()) {
    const v = state.settings[settingKey(el)];
    if (typeof v === 'boolean') el.checked = v; else if (v !== undefined) el.value = v;
  }
  if (state.settings.mosaicStone) $('mosaic').value = 'stone'; // older sessions had two buttons for it
  pins = state.pins; seed = state.seed; texts = state.texts ?? []; picked = null; showTexts(); // older sessions have no texts
  if (state.main) {
    const blob = new Blob([state.main.bytes], { type: 'image/jpeg' });
    await setMain(new File([blob], state.main.name)); if (main) main.blob = blob; // no second JPEG generation
    $('cropZoom').value = state.settings.cropZoom ?? 100; // a new main picture has reset it
    areas = state.areas ?? [];
    if (state.crop) crop = state.crop;
    else if (main && state.settings.pos) { // older sessions: 0 to 100 along the side that overflows
      const { width: w, height: h } = main.canvas, s = mainCrop(output()), at = (size, part) => (part / 2 + (size - part) * state.settings.pos / 100) / size;
      crop = { x: at(w, s.w), y: at(h, s.h) };
    }
  }
  const ids = [...state.photos, ...state.dupes], found = [];
  await eachPhoto(ids, async (id, i) => {
    try {
      const { name, bytes } = await readStoredPhoto(id), blob = new Blob([bytes], { type: 'image/jpeg' });
      // Size of the reduced copy on purpose: adding the original again then replaces it.
      found[i] = { ...await readPhoto({ name, open: async () => blob }), id, blob, at: state.aims?.[id] };
    } catch { /* unreadable copy: go on without it */ }
  });
  photos = found.slice(0, state.photos.length).filter(Boolean); dupes = found.slice(state.photos.length).filter(Boolean);
  setImporting(false); $('keep').checked = true; showLibrary();
}

/** Browsers allow no question of our own while a page closes, so it comes with the next visit. */
async function askAboutLastSession() {
  let state;
  try { state = await readState(); } catch { $('keepRow').hidden = true; return; } // no storage here
  $('keep').disabled = false;
  if (!state) return;
  $('againInfo').textContent = [state.main && iso(state.main.name), t('count', { n: num.format(state.photos.length) })].filter(Boolean).join(' · ');
  $('again').returnValue = '';
  $('again').onclose = () => { // Escape deletes nothing
    if ($('again').returnValue !== 'drop') return restoreSession(state);
    keepQueue = keepQueue.then(forgetSession).catch(() => say('saveBad'));
  };
  $('again').showModal();
}

// ---------- wiring ----------

let status = [];
const say = (...message) => { status = message; $('status').textContent = message.length ? t(...message) : ''; };
const buttons = () => {
  const next = !main && !word() ? 'main' : !stone() && !photos.length ? 'photos' : 'save', ready = next === 'save' && !(word() && !$('word').value.trim());
  document.body.dataset.next = next; // gold marks the next step
  $('busy').hidden = !!job || !ready; // matching runs until there is a job
  $('save').disabled = !job || saving; $('shuffle').disabled = !ready;
  $('focusMark').disabled = !main; $('swap').hidden = !ready || stone(); if ($('swap').hidden && swapping) setSwapping(false);
  for (const id of ['bright', 'colour', 'through', 'tilt', 'focusThrough']) $(id).disabled = !job; // they only act on a finished mosaic
};

$('panel').addEventListener('submit', e => e.preventDefault());
$('panel').addEventListener('input', e => {
  if (e.target.type === 'file' || e.target.id === 'lang' || e.target.id === 'keep') return;
  if (e.target.closest('#textSet')) return editText(e.target);
  remember();
  if (e.target.id === 'center') photos.forEach(placeThumb);
  if (e.target.id === 'kind') return; // only matters when saving
  if (marking && (e.target.id === 'focusOn' || e.target.name === 'brush')) setMarking(false);
  if (e.target.name === 'brush') { cursor = null; swapping = false; $('swap').ariaPressed = false; showPins(grid()); return paintTexts(); }
  if (e.target.id === 'wordColor') return update(job ?? prev); // every photo stays in its tile
  if (['bright', 'colour', 'through', 'tilt', 'focusThrough', 'dye', 'wordTint', 'wordBack'].includes(e.target.id) && (job || !word())) repaint(); else update();
});
$('mainFile').onchange = e => { setMain(e.target.files[0]); e.target.value = ''; };
$('libFiles').onchange = e => { addPhotos(e.target.files); e.target.value = ''; };
$('clear').onclick = () => { if (confirm(t('clearAsk'))) { photos = []; dupes = []; badPhotos = []; showWarning(); showLibrary(); } };
$('warnClose').onclick = () => { badMain = []; badPhotos = []; showWarning(); };
$('shuffle').onclick = () => { seed++; update(); };
$('save').onclick = save;
$('guideOpen').onclick = openGuide;
$('guide').onclick = e => { if (e.target === $('guide')) $('guide').close(); }; // click on the backdrop
const toggleZoom = $('zoom').onclick = () => {
  const on = $('stage').classList.toggle('zoomed'); $('zoom').ariaPressed = on; $('zoom').textContent = t(on ? 'zoomOut' : 'zoomIn');
};
$('preview').onclick = e => { if (pressed || marking) return; if (swapping) { aim(e); return openSwap(); } if (!brush()) return photos.length || main && !word() ? toggleZoom() : $(word() ? 'libFiles' : 'mainFile').click(); aim(e); togglePin(); };
$('preview').onpointermove = e => { if (tiling() && !marking && e.pointerType !== 'touch') aim(e); };
$('preview').onpointerleave = () => { cursor = null; showCursor(); };
$('preview').onkeydown = e => {
  if (marking) return markByKey(e);
  const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], Enter: [0, 0], ' ': [0, 0] }[e.key];
  if (!step) return;
  if (!tiling() && picked && (step[0] || step[1])) {
    e.preventDefault(); const by = e.shiftKey ? 0.05 : 0.005;
    moveText(picked, picked.x + step[0] * by, picked.y + step[1] * by); return textChanged(picked.inside);
  }
  if (!tiling()) return;
  e.preventDefault();
  if (swapping) { // from the edge of the current tile to the next one, whatever its size
    if (!cursor || !job) cursor = tileAt(...(({ cols, rows }) => [cols / 2, rows / 2])(grid()));
    else if (!step[0] && !step[1]) return openSwap();
    else { const [x, y, s] = cursor, to = d => d > 0 ? s : d < 0 ? -0.01 : 0; // just across the edge, split tiles are small
      cursor = tileAt(x + to(step[0]), y + to(step[1])) ?? cursor; }
    return showCursor(grid());
  }
  const g = grid(), s = Math.min(brush(), g.cols, g.rows), [x, y] = cursor ?? [Math.floor((g.cols - s) / 2), Math.floor((g.rows - s) / 2)];
  const had = cursor, to = (v, n) => Math.min(n - s, Math.max(0, v));
  cursor = [to(x + step[0], g.cols), to(y + step[1], g.rows), s]; showCursor(g);
  if (had && !step[0] && !step[1]) togglePin();
};
$('unpin').onclick = () => { pins = pins.flatMap(p => p.photo ? [{ ...p, auto: true }] : []); update(job ?? prev); };
$('unlock').onclick = () => {
  const g = job?.g ?? grid(); for (const { block, pin } of placePins(pins, g.cols, g.rows)) if (pin.photo) loose.add(block.join());
  pins = pins.flatMap(releasePin); update(job ?? prev);
};
$('swapClose').onclick = () => $('swapBox').close();
$('photoBox').onclick = e => { if (e.target === $('photoBox')) $('photoBox').close(); };
$('swapBox').onclick = e => { if (e.target === $('swapBox')) $('swapBox').close(); };
$('swap').onclick = () => setSwapping(!swapping);
for (const [id, take] of [['mainDrop', f => setMain(f[0])], ['stage', f => word() ? addPhotos(f) : setMain(f[0])], ['library', addPhotos]]) {
  const el = $(id);
  el.addEventListener('dragover', () => el.classList.add('over'));
  el.addEventListener('dragleave', () => el.classList.remove('over'));
  el.addEventListener('drop', e => { el.classList.remove('over'); take(e.dataTransfer.files); });
}
for (const t of ['dragover', 'drop']) addEventListener(t, e => e.preventDefault()); // a missed drop must not navigate away
addEventListener('beforeunload', e => { if (photos.length && (unsaved || !$('keep').checked)) e.preventDefault(); });

// ---------- start screen ----------

/** The kinds of mosaic come first, on their own. The page header is there or above the settings, never twice. */
function showStart(on) {
  $('start').hidden = !on; document.body.toggleAttribute('data-start', on);
  $(on ? 'start' : 'panel').prepend($('top'));
}

function chooseMode(mode) {
  const first = !document.body.dataset.chosen; document.body.dataset.chosen = 1;
  showStart(false); scrollTo(0, 0);
  if (first || mode !== $('mosaic').value) {
    $('mosaic').value = mode;
    if (swapping) setSwapping(false); if (marking) setMarking(false);
    picked = null; showTexts(); update();
  }
  (mode === 'word' ? $('word') : $('mainFile')).focus({ preventScroll: true });
  if (mode === 'word') $('word').select();
}
for (const b of document.querySelectorAll('#modes button')) b.onclick = () => chooseMode(b.value);
$('modeChange').onclick = () => { showStart(true); document.querySelector(`#modes [value=${$('mosaic').value}]`).focus(); };

// ---------- language ----------

function relabel() { // texts only, the mosaic stays as it is
  $('flag').textContent = FLAGS[$('lang').value];
  for (const el of document.querySelectorAll('[data-t]')) rich(el, t(el.dataset.t));
  for (const el of document.querySelectorAll('[data-aria]')) el.ariaLabel = t(el.dataset.aria);
  for (const o of $('aspect').options) { const [key, ratio] = o.dataset.shape.split(' '); o.textContent = `${t(key)} ${iso(ratio)}`; }
  $('zoom').textContent = t($('stage').classList.contains('zoomed') ? 'zoomOut' : 'zoomIn');
  fillFormats(); showMainLabel(); renderLibrary(); showWarning(); layout(); say(...status);
  if (shown && !stone()) describe(shown);
  if (job?.stones ?? demo) $('stoneInfo').textContent = t('stoneInfo', { n: num.format((job ?? demo).stones.start.length - 1) });
}

for (const a of document.querySelectorAll('a[href$="comments/"]')) a.href = a.href; // full address, choosing a language changes what a relative one means
if (!makeCanvas(1, 1)[0].toDataURL('image/webp').startsWith('data:image/webp')) $('kind').querySelector('[value=webp]').remove(); // Safari can't write it
for (const id of ['textFont', 'wordFont']) $(id).append(...Object.keys(FONTS).map(f => { const o = new Option('', f); o.dataset.t = `font_${f}`; return o; }));
$('wordFont').value = 'poster';
$('lang').append(...Object.entries(LANGS).map(([code, name]) => { const o = new Option(name, code); o.lang = code; return o; }));
$('lang').onchange = async () => {
  if (!await setLang($('lang').value)) return;
  history.replaceState(null, '', pageOf($('lang').value)); // no page load, that would drop the photos
  relabel();
};
$('lang').value = await startLang();
relabel();
showLibrary();
await askAboutLastSession();
