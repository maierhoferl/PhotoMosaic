// node test.mjs
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import * as c from './core.js';
import { existsSync, readFileSync } from 'node:fs';
import { fitPhotos } from './fit.js';
import { FONTS, drawWord, hitsText, measureText, outlineFor, wordAspect } from './text.js';
import { a4Sheets, buildPdf, onePage } from './pdf.js';
import { listZipImages } from './zip.js';
import { photoSide, viewerPage } from './viewer.js';
import { pages } from './pages.mjs';
import libheif from './libheif/libheif.mjs';
import { decodeHeic, isHeic } from './heic.js';
import { findFaces, look } from './faces.js';

const near = (a, b, e = 1.5) => a.forEach((v, i) => assert(Math.abs(v - b[i]) < e, `${a} vs ${b}`));

// crop
assert.deepEqual(c.coverCrop(200, 100, 1, 0.5, 0.5, 2), { x: 75, y: 25, w: 50, h: 50 });
assert.deepEqual(c.coverCrop(200, 100, 2, 1, 0, 4), { x: 150, y: 0, w: 50, h: 25 }, 'the frame stays on the picture');
assert.deepEqual(c.coverCrop(200, 100, 1, 0), { x: 0, y: 0, w: 100, h: 100 });
assert.deepEqual(c.coverCrop(100, 200, 1, 0.5, 1), { x: 0, y: 100, w: 100, h: 100 });

// photo crops: faces stay whole, several if they fit, else the largest; without faces the detail wins, in doubt the middle
{
  const none = { faces: [], cols: new Float32Array(32), rows: new Float32Array(32) }, faces = (...f) => ({ ...none, faces: f });
  const crop = (focus, w, h, a) => { const { x, y } = c.aimAt(focus, w, h, a); return c.coverCrop(w, h, a, x, y); };
  assert.deepEqual(crop(none, 300, 200, 1), c.coverCrop(300, 200, 1));
  assert.equal(crop(faces([0.3, 0, 0.6, 0.2]), 100, 200, 1).y, 0, 'a head at the top edge');
  const two = crop(faces([0.02, 0.2, 0.2, 0.5], [0.4, 0.2, 0.5, 0.4]), 200, 100, 1); assert(two.x <= 4 && two.x + two.w >= 100, 'both fit');
  const far = crop(faces([0.7, 0.2, 0.95, 0.5], [0, 0.2, 0.1, 0.4]), 200, 100, 1); assert(far.x <= 140 && far.x + far.w >= 190, 'the larger one');
  // a selfie: a man cut by the top edge, a woman, and a child further down, so the crop has to start at the top
  const family = crop(faces([0.08, 0, 0.5, 0.33], [0.48, 0.06, 0.85, 0.48], [0.41, 0.43, 0.65, 0.71]), 360, 427, 1); assert(family.y < 3, `top ${family.y}`);
  const low = crop(faces([0.1, 0, 0.5, 0.3], [0.4, 0.7, 0.6, 0.85]), 100, 200, 1); assert(low.y <= 1, 'a large face is not cut for a small one');
  const most = crop(faces([0.3, 0.2, 0.5, 0.6], [0.55, 0.2, 0.85, 0.45]), 200, 100, 1); assert(most.x <= 60.001 && most.x >= 55, `as much of both as possible ${most.x}`);
  const w = 96, h = 192, data = new Uint8ClampedArray(w * h * 4).fill(200);
  for (let y = 10; y < 50; y++) for (let x = 20; x < 70; x++) data.set((x >> 2) + (y >> 2) & 1 ? [200, 20, 20] : [20, 20, 20], (y * w + x) * 4);
  const s = crop({ faces: [], ...c.detailProfile(data, w, h) }, w, h, 1); assert(s.y <= 10 && s.y + s.h >= 50, 'detail');
  const plain = new Uint8ClampedArray(w * h * 4).fill(200); assert.deepEqual(crop({ faces: [], ...c.detailProfile(plain, w, h) }, w, h, 1), c.coverCrop(w, h, 1));
  assert.deepEqual(await findFaces(plain, w, h), []);
  // the network gives what the original model gives in ONNX Runtime for this made-up picture: least, most and mean of every output
  const made = new Uint8ClampedArray(96 * 64 * 4); for (let y = 0; y < 64; y++) for (let x = 0; x < 96; x++) made.set([y * x % 256, (y * 7 + x * 3) % 256, (x * x + y) % 256, 255], (y * 96 + x) * 4);
  const wanted = [[[0.4714, 0.684, 0.5494], [0.443, 0.5524, 0.4896], [0.4745, 0.5098, 0.4905]], [[-0.2903, 1.9524, 0.8397], [-0.1314, 0.6242, 0.2518], [0.2882, 1.0487, 0.7226]], [[0.0, 0.0004, 0.0], [0.0, 0.0004, 0.0], [0.0, 0.0003, 0.0001]]];
  (await look(made, 96, 64)).forEach((three, k) => three.forEach((g, i) => {
    const v = [...g.v].map(s => k === 1 ? s : 1 / (1 + Math.exp(-s)));
    near([Math.min(...v), Math.max(...v), v.reduce((a, b) => a + b) / v.length], wanted[k][i], 2e-3);
  }));
}

// correction: applying multiply then screen to the mean must hit the target
const apply = (m, { mul, scr }) => m.map((v, i) => { const a = v * mul[i] / 255; return 255 - (255 - a) * (255 - scr[i]) / 255; });
const luma = ([r, g, b]) => 0.299 * r + 0.587 * g + 0.114 * b;
for (const [m, t] of [[[200, 100, 50], [30, 60, 90]], [[20, 40, 60], [220, 200, 180]], [[0, 0, 0], [255, 255, 255]], [[255, 255, 255], [0, 0, 0]]]) {
  near(apply(m, c.correction(m, t, 1, 1)), t);
  near([luma(apply(m, c.correction(m, t, 1, 0)))], [luma(t)]);
  near(apply(m, c.correction(m, t, 0, 0)), m);
}

// trace: every field reaches the main picture at full strength, stays as it is at 0, meets halfway at 0.5
{
  const now = [200, 100, 50, 20, 40, 60, 0, 0, 0, 255, 255, 255], want = [30, 60, 90, 220, 200, 180, 255, 128, 0, 0, 0, 0];
  for (const a of [0, 0.5, 1]) {
    const { mul, scr } = c.traceMaps(Float32Array.from(now), Float32Array.from(want), a);
    for (let i = 0; i < 4; i++) {
      const m = now.slice(i * 3, i * 3 + 3), at = d => [...d.slice(i * 4, i * 4 + 3)];
      near(apply(m, { mul: at(mul), scr: at(scr) }), m.map((v, k) => v + a * (want[i * 3 + k] - v)));
      assert(mul[i * 4 + 3] === 255 && scr[i * 4 + 3] === 255);
    }
  }
}

// matching: a photo identical to a tile wins, copies keep their distance, any library size works
const flat = vals => Float32Array.from(vals.flatMap(v => Array(c.FEAT).fill(v)));
assert.deepEqual([...c.matchTiles(flat([10, 240]), flat([240, 10]), 2, 1, c.layoutBlocks(null, 2, 1, [], 0))], [1, 0]);
for (const sizes of [[], [2], [2, 3, 4]]) for (const n of [1, 2, 9, 30, 200]) {
  const cols = 24, rows = 17, blocks = c.layoutBlocks(null, cols, rows, sizes, 0.6, 3), R = c.repeatRadius(n);
  const a = c.matchTiles(flat(blocks.map(() => 128)), flat(Array.from({ length: n }, (_, i) => i)), cols, rows, blocks, 7);
  assert(a.every(p => p >= 0 && p < n));
  const gap = (p, s, q, t) => Math.max(q - p - s, p - q - t); // free tiles between two spans
  a.forEach((p, i) => a.forEach((q, k) => {
    const [x, y, s] = blocks[i], [u, v, t] = blocks[k];
    if (i < k && p === q) assert(Math.max(gap(x, s, u, t), gap(y, s, v, t)) >= R, `n=${n} sizes=${sizes}`);
  }));
}

// blocks: cover every tile exactly once, respect share, avoid detail; oversized blocks are dropped
for (const [sizes, share] of [[[], 0.5], [[2], 0.3], [[2, 3, 4], 0.5], [[4], 1]]) {
  const cols = 41, rows = 29, hit = new Uint8Array(cols * rows), blocks = c.layoutBlocks(null, cols, rows, sizes, share, 5);
  for (const [x, y, s] of blocks) for (let j = y; j < y + s; j++) for (let i = x; i < x + s; i++) { assert(i < cols && j < rows); hit[j * cols + i]++; }
  assert(hit.every(v => v === 1));
  const got = blocks.reduce((m, b) => m + (b[2] > 1 ? b[2] ** 2 : 0), 0) / hit.length;
  if (sizes.length && share < 1) assert(Math.abs(got - share) < 0.03, `share ${got}`);
}
assert(c.layoutBlocks(null, 3, 2, [4, 3], 1).every(b => b[2] === 1));
{
  const cols = 20, rows = 10, w = cols * c.SUB, means = new Float32Array(w * rows * c.SUB * 3).fill(100);
  for (let i = 0; i < means.length; i++) { const px = Math.floor(i / 3); if (px % w >= w / 2) means[i] = (px + Math.floor(px / w)) % 2 * 255; } // right half: checkerboard
  const blocks = c.layoutBlocks(means, cols, rows, [2], 0.3);
  assert(blocks.filter(b => b[2] > 1).every(b => b[0] + 2 <= cols / 2), 'large blocks stay in the calm half');
  const f = c.blockFeatures(Float32Array.from(means, (_, i) => Math.floor(i / 3) % w), cols, [[2, 0, 2]]);
  assert.deepEqual([f[0], f[3], f[6], f[9]], [8.5, 10.5, 12.5, 14.5]);
}

// hand-placed blocks: kept as is, the rest still covers the sheet, positions survive grid changes
{
  const pins = [{ u: 0.5, v: 0.5, s: 4 }, { u: 0.1, v: 0.1, s: 1 }, { u: 0.52, v: 0.5, s: 2 }, { u: 1, v: 1, s: 3 }], cols = 40, rows = 30;
  const pinned = c.pinnedBlocks(pins, cols, rows);
  assert.deepEqual(pinned, [[37, 27, 3], [20, 14, 2], [4, 3, 1]].map(b => b), 'newest wins, clamped to the sheet');
  for (let x = 0; x <= 36; x++) assert.equal(c.pinnedBlocks([{ u: (x + 2) / cols, v: 0.5, s: 4 }], cols, rows)[0][0], x, 'round trip');
  assert.deepEqual(c.pinnedBlocks(pins, 1, 1).map(b => b[2]), [1]);
  const before = c.layoutBlocks(null, cols, rows, [2, 3], 0.5, 1), blocks = c.layoutBlocks(null, cols, rows, [2, 3], 0.5, 1, pinned);
  for (const p of pinned) assert(blocks.some(b => b.join() === p.join()));
  assert.equal(blocks.reduce((m, b) => m + b[2] ** 2, 0), cols * rows);
  blocks.forEach((a, i) => blocks.forEach((b, k) => { if (i < k) assert(!c.overlaps(a, b)); }));
  for (const n of [1, 3, 9, 200]) { // kept photos stay, new blocks always get one
    const photos = flat(Array.from({ length: n }, (_, i) => i)), feat = b => flat(b.map(() => 128));
    const first = c.matchTiles(feat(before), photos, cols, rows, before, 1), old = new Map(before.map((b, i) => [b.join(), first[i]]));
    const keep = Int32Array.from(blocks, b => old.get(b.join()) ?? -1), second = c.matchTiles(feat(blocks), photos, cols, rows, blocks, 1, keep);
    assert(second.every((p, i) => p >= 0 && p < n && (keep[i] < 0 || p === keep[i])));
  }
}

// repeats: the limits hold, too few photos bend them evenly, automatic is unchanged, kept photos win
{
  const cols = 20, rows = 12, blocks = c.layoutBlocks(null, cols, rows, [2], 0.3, 2), total = blocks.length, cells = flat(blocks.map((_, i) => i % 200));
  const lib = n => flat(Array.from({ length: n }, (_, i) => i * 255 / n)), uses = a => a.reduce((m, p) => (m[p] = (m[p] ?? 0) + 1, m), []);
  const run = (n, limits, keep = null) => c.matchTiles(cells, lib(n), cols, rows, blocks, 4, keep, limits);
  const closest = a => { let m = Infinity; blocks.forEach(([x, y, s], i) => blocks.forEach(([u, v, t], k) => { if (i < k && a[i] === a[k]) m = Math.min(m, Math.max(u - x - s, x - u - t, v - y - s, y - v - t)); })); return m; };
  for (const max of [1, 2, 5]) assert(Math.max(...uses(run(Math.ceil(total / max), { max })).filter(Boolean)) <= max, `max ${max}`);
  const few = uses(run(10, { max: 1 })); assert(Math.max(...few) - Math.min(...few) <= 1, 'too few photos: spread evenly');
  assert(closest(run(200, { gap: 5 })) >= 5); assert(closest(run(200, { gap: 5, max: 9 })) >= 5);
  assert(run(3, { gap: 15 }).every(p => p >= 0 && p < 3), 'an impossible distance still fills the sheet');
  assert.deepEqual(run(50, { gap: null, max: null }), run(50));
  const keep = new Int32Array(total).fill(-1); keep[3] = keep[4] = keep[5] = 7;
  const kept = run(total, { max: 1 }, keep); assert([3, 4, 5].every(i => kept[i] === 7)); assert.equal(uses(kept)[7], 3);
}

// swapping: best match first, a kept block of the layout moves nothing else, releasing takes only what swapping added
{
  assert.deepEqual(c.rankPhotos(flat([0, 100]), flat([10, 90, 200, 101]), 1), [3, 1, 0, 2]);
  const cols = 24, rows = 18, before = c.layoutBlocks(null, cols, rows, [2, 3, 4], 0.6, 9), sorted = b => b.map(String).sort();
  for (const b of before) assert.deepEqual(sorted(c.layoutBlocks(null, cols, rows, [2, 3, 4], 0.6, 9, [], [b])), sorted(before), String(b));
  const hand = { u: 0.5, v: 0.5, s: 2 }, all = [hand, { ...hand, photo: 'a' }, { ...hand, photo: 'b', auto: true }];
  assert.deepEqual(all.flatMap(c.releasePin), [hand, hand]);
  assert.equal(c.placePins(all, cols, rows)[0].pin.photo, 'b');
}

// tilt: stable per block, uses both directions, and the enlarged photo still covers its tile's corners
{
  const all = Array.from({ length: 600 }, (_, i) => c.tiltOf([i % 30, Math.floor(i / 30), 1], 1));
  assert.equal(c.tiltOf([4, 7, 2], 3), c.tiltOf([4, 7, 2], 3)); assert.notEqual(c.tiltOf([4, 7, 2], 3), c.tiltOf([4, 7, 2], 4));
  assert(all.every(v => Math.abs(v) <= 1) && Math.min(...all) < -0.9 && Math.max(...all) > 0.9);
  assert(Math.abs(all.reduce((a, b) => a + b) / all.length) < 0.1);
  assert.equal(c.tiltScale(0, 3, 2), 1);
  for (const [w, h] of [[1, 1], [3, 2], [2, 3]]) for (const a of [-0.5, 0.1, 0.5]) for (const sx of [-1, 1]) {
    const k = c.tiltScale(a, w, h) + 1e-9, x = sx * w / 2, y = h / 2;
    assert(Math.abs(x * Math.cos(a) + y * Math.sin(a)) <= w * k / 2 && Math.abs(y * Math.cos(a) - x * Math.sin(a)) <= h * k / 2);
  }
}

// translations: same keys and placeholders everywhere, and every key used in the app exists
{
  const { readFileSync, readdirSync } = await import('node:fs'), { LANGS, FLAGS } = await import('./i18n.js');
  const read = f => readFileSync(new URL(f, import.meta.url), 'utf8'), load = async l => (await import(`./lang/${l}.js`)).default;
  const en = await load('en'), marks = s => (s.match(/\{\w+\}|\[.+?\]|\*\*/g) ?? []).sort().join();
  assert.deepEqual(readdirSync(new URL('lang', import.meta.url)).sort(), Object.keys(LANGS).map(l => `${l}.js`).sort());
  assert.deepEqual(Object.keys(FLAGS), Object.keys(LANGS));
  for (const l of Object.keys(LANGS)) {
    const d = await load(l);
    assert.deepEqual(Object.keys(d).sort(), Object.keys(en).sort(), l);
    for (const k in en) { assert(d[k].trim(), `${l}.${k}`); assert.equal(marks(d[k]), marks(en[k]), `${l}.${k}`); }
  }
  for (const [, k] of (read('index.html') + read('comments/index.html')).matchAll(/data-(?:t|aria|shape)="(\w+)/g)) assert(k in en, k);
  for (const [, k] of (read('app.js') + read('guide.js') + read('comments.js')).matchAll(/\b(?:t|say)\('(\w+)'/g)) assert(k in en, k);
}

// marked areas: split tiles cover the sheet exactly, keep hand-placed blocks whole, and copies of a photo stay apart
{
  const cols = 12, rows = 9, areas = [{ x: 0.5, y: 0.5, rx: 0.2, ry: 0.25 }], pinned = [[6, 4, 1]], start = c.layoutBlocks(null, cols, rows, [2, 3], 0.6, 1, pinned);
  assert.deepEqual(c.splitBlocks(start, cols, rows, areas, 1), start, 'switched off, nothing changes');
  for (const div of [2, 4]) {
    const blocks = c.splitBlocks(start, cols, rows, areas, div, pinned), seen = new Uint8Array(cols * rows * div * div);
    for (const [x, y, s] of blocks) for (let j = y * div; j < (y + s) * div; j++) for (let i = x * div; i < (x + s) * div; i++) seen[j * cols * div + i]++;
    assert(seen.every(v => v === 1), 'no gap, no overlap'); assert(blocks.some(b => b.join() === '6,4,1'));
    assert.equal(Math.min(...blocks.map(b => b[2])), 1 / div); assert(start.some(b => b[0] === 0 && blocks.some(d => d.join() === b.join())), 'far away nothing changes');
    const [x, y, s] = blocks.find(b => b[2] < 1), at = [{ u: (x + s / 2) / cols, v: (y + s / 2) / rows, s }];
    assert.deepEqual(c.pinnedBlocks(at, cols, rows), [[x, y, s]], 'a photo kept in a split tile finds it again');
    const per = c.SUB * div, ramp = Float32Array.from({ length: cols * per * rows * per * 3 }, (_, i) => Math.floor(i / 3) % (cols * per));
    const f = c.blockFeatures(ramp, cols, [[x, y, s]], per); near([f[0], f[3]], [x * per + (per * s / c.SUB - 1) / 2, x * per + per * s / c.SUB * 1.5 - 0.5], 1e-3);
    assert.equal(c.traceSub(20, 28, div) % per, 0); assert(c.traceSub(20, 15, div) * 20 >= 400);
    // no two copies next to each other, measured in tiles of their size
    const n = 60, cells = new Float32Array(blocks.length * c.FEAT).fill(128), lib = Float32Array.from({ length: n * c.FEAT }, (_, i) => Math.floor(i / c.FEAT));
    const big = blocks.map(b => b.map(v => v * div)), got = c.matchTiles(cells, lib, cols * div, rows * div, big, 3, null, { gap: 1, unit: div });
    big.forEach((a, i) => big.forEach((b, j) => {
      if (j <= i || got[i] !== got[j]) return;
      const free = Math.max(b[0] - a[0] - a[2], a[0] - b[0] - b[2], b[1] - a[1] - a[2], a[1] - b[1] - b[2]);
      assert(free >= Math.min(a[2], b[2], div), `${a} ${b}`);
    }));
  }
  for (const r of c.cropsOf(300, 200, 1)) assert(r.x >= 0 && r.y >= 0 && r.x + r.w <= 300.001 && r.y + r.h <= 200.001 && Math.abs(r.w - r.h) < 1e-6);
}

// words: tiles only where the letters are, whole photos only where a tile is mostly inside, and pins outside the letters go
{
  const cols = 8, rows = 4, cover = Array.from({ length: 32 }, (_, i) => [0, 0.2, 1, 1, 1, 1, 0.7, 0][i % 8]), at = b => b.flatMap(([x, y, s]) => Array.from({ length: s * s }, (_, i) => (y + Math.floor(i / s)) * cols + x + i % s)).sort((a, b) => a - b);
  const inside = test => cover.flatMap((v, i) => test(v) ? [i] : []);
  for (const sizes of [[], [2], [2, 3]]) for (const pins of [[], [[0, 0, 1], [7, 3, 1]], [[2, 0, 2]]]) {
    assert.deepEqual(at(c.wordBlocks(cover, cols, rows, true, sizes, 0.8, 1, pins)), inside(v => v >= 0.5), 'whole photos');
    assert.deepEqual(at(c.wordBlocks(cover, cols, rows, false, sizes, 0.8, 1, pins)), inside(v => v > 0), 'cut to shape');
  }
  assert(c.wordBlocks(cover, cols, rows, true, [2], 1).some(b => b[2] === 2)); assert.deepEqual(c.wordBlocks(new Array(32).fill(0), cols, rows, false, [2], 1), []);
}

// whole photos: strokes thinner than a tile stay complete, also between two tiles, but a mere edge of a letter adds no tile
{
  const w = 48, h = 32, owner = Int32Array.from({ length: w * h }, (_, i) => (Math.floor(i / w) >> 3) * 6 + (i % w >> 3));
  const kept = test => [...c.wholeCover(Float32Array.from({ length: w * h }, (_, i) => +test(i % w, Math.floor(i / w))), w, h, owner, 24)].flatMap((v, i) => v >= 0.5 ? [i] : []);
  assert.deepEqual(kept((x, y) => y === 12), [6, 7, 8, 9, 10, 11], 'thin line');
  assert.deepEqual([...new Set(kept((x, y) => x > 13 && x < 18).map(i => Math.floor(i / 6)))], [0, 1, 2, 3], 'line between two tiles');
  assert.deepEqual(kept((x, y) => x < 18), [0, 1, 6, 7, 12, 13, 18, 19], 'edge'); assert.deepEqual(kept(() => false), []);
}

// photos off the grid can share a base tile: every one still gets a photo, also when only the one lying there has uses left
for (let seed = 1; seed <= 20; seed++) {
  const blocks = Array.from({ length: 8 }, (_, i) => [i >> 1, 0, 1]), got = c.matchTiles(new Float32Array(8 * c.FEAT), new Float32Array(4 * c.FEAT), 4, 1, blocks, seed, null, { max: 2 });
  assert(got.every(p => p >= 0), 'a photo for every tile');
}

// photos turned to fit: they follow the edges, hardly overlap, fill the shape, and thin strokes stay complete
{
  const w = 240, h = 240, ink = test => Float32Array.from({ length: w * h }, (_, i) => +test(i % w - 119.5, Math.floor(i / w) - 119.5));
  const holds = ([x, y, a], u, v, half = 4) => { const c = Math.cos(a), s = Math.sin(a), dx = u - x, dy = v - y; return Math.abs(dx * c + dy * s) <= half && Math.abs(dy * c - dx * s) <= half; };
  const disc = ink((x, y) => Math.hypot(x, y) < 90), laid = fitPhotos(disc, w, h, 8, 8); let bare = 0, twice = 0, beyond = 0, all = 0;
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) { const n = laid.filter(p => holds(p, x + 0.5, y + 0.5)).length; if (disc[y * w + x]) { all++; bare += !n; twice += n > 1; } else beyond += !!n; }
  assert(bare < 0.12 * all && twice < 0.12 * all && beyond < 0.06 * all, `${bare} ${twice} ${beyond} of ${all}`);
  assert(laid.every(p => Math.abs(p[2]) <= Math.PI / 4 + 1e-6));
  for (const [x, y, a] of laid) { const r = Math.hypot(x - 120, y - 120); if (r > 82) assert(Math.abs(Math.sin(2 * (a - Math.atan2(y - 120, x - 120)))) < 0.35, 'along the edge'); }
  for (const [tw, th] of [[8, 8], [9.8, 6.5], [6.5, 9.8]]) for (const [x, y] of fitPhotos(disc, w, h, tw, th)) assert(Math.hypot(x - 120, y - 120) < 88, 'no photo half beyond the edge');
  const heart = ink((x, y) => { const u = x / 80, v = -y / 80; return (u * u + v * v - 1) ** 3 - u * u * v ** 3 < 0; }); // sample points of each photo beyond the edge
  for (const [tw, th] of [[8, 8], [9.8, 6.5], [6.5, 9.8]]) for (const [x, y, a] of fitPhotos(heart, w, h, tw, th)) {
    let off = 0; for (let j = 0; j < 100; j++) { const u = ((j % 10 + 0.5) / 10 - 0.5) * tw, v = ((Math.floor(j / 10) + 0.5) / 10 - 0.5) * th; off += 1 - heart[Math.floor(y + u * Math.sin(a) + v * Math.cos(a)) * w + Math.floor(x + u * Math.cos(a) - v * Math.sin(a))]; }
    assert(off < (y > 180 ? 75 : 40), `${off} % of a photo at ${x} ${y} beyond the edge`); // the tip is narrower than a photo
  }
  const line = fitPhotos(ink((x, y) => Math.abs(x - y) < 1 && Math.abs(x) < 80), w, h, 8, 8);
  for (let k = -78; k <= 78; k += 2) assert(line.some(p => holds(p, 119.5 + k, 119.5 + k, 7)), `gap at ${k}`);
  assert.deepEqual(fitPhotos(new Float32Array(w * h), w, h, 8, 8), []);
}

// a word fills the sheet inside its margin, centred by its ink, whatever the format and the number of lines
{
  let k = 1, dx = 0, dy = 0; const drawn = [], ctx = { save() {}, restore() { k = 1; dx = dy = 0; }, translate(x, y) { dx = x; dy = y; }, scale(s) { k = s; }, size: () => parseFloat(ctx.font.split(' ')[1]), // glyphs half as wide as high, ink from 0.7 above to 0.1 below the baseline
    measureText: s => ({ actualBoundingBoxLeft: s.length * ctx.size() / 4, actualBoundingBoxRight: s.length * ctx.size() / 4, actualBoundingBoxAscent: 0.7 * ctx.size(), actualBoundingBoxDescent: 0.1 * ctx.size() }),
    fillText: (s, x, y) => { assert(ctx.size() <= 2000, 'Firefox draws no larger font'); const m = ctx.measureText(s); drawn.push([dx + k * (x - m.actualBoundingBoxLeft), dy + k * (y - m.actualBoundingBoxAscent), dx + k * (x + m.actualBoundingBoxRight), dy + k * (y + m.actualBoundingBoxDescent)]); } };
  for (const text of ['Mum', ' LO \n\nVE', 'I']) for (const [W, H] of [[400, 300], [300, 400], [1000, 100], [20000, 9000]]) {
    drawn.length = 0; drawWord(ctx, { text, font: 'poster' }, W, H);
    const [l, t] = [0, 1].map(i => Math.min(...drawn.map(d => d[i]))), [r, b] = [2, 3].map(i => Math.max(...drawn.map(d => d[i]))), pad = 0.06 * Math.min(W, H);
    near([l + r, t + b], [W, H], 1e-6); near([Math.min(l, t)], [pad], 1e-6);
    const best = wordAspect(ctx, { text, font: 'poster' }); drawn.length = 0; drawWord(ctx, { text, font: 'poster' }, 100 * best, 100);
    near([Math.min(...drawn.map(d => d[0]))], [Math.min(...drawn.map(d => d[1]))], 1e-6);
  }
  drawn.length = 0; drawWord(ctx, { text: ' \n', font: 'poster' }, 100, 100); assert.equal(drawn.length, 0); assert(wordAspect(ctx, { text: '', font: 'poster' }) > 0);
}

// text boxes: same place on every sheet size, turned boxes are hit where they are seen
{
  const ctx = { measureText: l => ({ width: l.length * parseFloat(ctx.font.split(' ')[1]) / 2 }) };
  const box = { text: 'wide text', font: 'serif', color: '#ffffff', size: 10, angle: 90, inside: false, x: 0.5, y: 0.25 };
  const a = measureText(ctx, box, 1000, 2000), b = measureText(ctx, box, 100, 200);
  near([a.x, a.y, a.w, a.h], [b.x, b.y, b.w, b.h].map(v => v * 10), 1e-6);
  assert(hitsText(a, 500, 500 + a.w / 2 - 1)); assert(!hitsText(a, 500 + a.w / 2 - 1, 500));
  assert(measureText(ctx, { ...box, text: '' }, 1000, 2000).w > 0, 'an emptied box can still be grabbed');
  assert(measureText(ctx, { ...box, text: 'a\nb' }, 1000, 2000).h > a.h);
  assert.deepEqual([outlineFor('#ffffff'), outlineFor('#102030')], ['#000000', '#ffffff']);
  const en = (await import('./lang/en.js')).default;
  for (const f in FONTS) assert(en[`font_${f}`], f);
}

// duplicates
const img = (f, w = 96, h = 72) => { const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d.set([...f(x / w, y / h), 255], (y * w + x) * 4); return c.fingerprint(d, w, h); };
const scene = (x, y) => [255 * x, 255 * y, 128 + 100 * Math.sin(9 * x)];
assert(c.isDuplicate(img(scene), img((x, y) => scene(x, y).map(v => v + 2))), 'recompressed');
assert(c.isDuplicate(img(scene), img(scene, 128, 96)), 'resized');
assert(!c.isDuplicate(img(scene), img((x, y) => scene(1 - x, y))), 'mirrored');
assert(!c.isDuplicate(img(() => [120, 160, 220]), img(() => [123, 163, 223])), 'two different skies');

// JPEG density, with and without an existing JFIF header
for (const head of [[0xFF, 0xD8, 0xFF, 0xE0, 0, 16, 0x4A, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0], [0xFF, 0xD8, 0xFF, 0xDB, ...Array(16).fill(0)]]) {
  const { header } = c.jpegDpiHeader(Uint8Array.from(head), 300);
  assert.deepEqual([...header.slice(13, 18)], [1, 1, 44, 1, 44]);
}

// PNG resolution: 300 dpi = 11811 per metre, checksum as other programs write it
assert.equal(Buffer.from(c.pngDpiChunk(300)).toString('hex'), '000000097048597300002e2300002e230178a53f76');

// PDF: every offset hits its object, the JPEG sits inside once and unchanged; A4 sheets cover the picture without a needless one
{
  const cm = 72 / 2.54, jpeg = new Blob([Uint8Array.of(0xFF, 0xD8, 1, 2, 3, 0xFF, 0xD9)]);
  for (const pages of [onePage(30 * cm, 40 * cm), a4Sheets(30 * cm, 40 * cm)]) {
    const pdf = Buffer.from(await buildPdf(jpeg, 300, 400, pages).arrayBuffer()).toString('latin1');
    const xref = +pdf.match(/startxref\n(\d+)/)[1], offsets = [...pdf.slice(xref).matchAll(/^(\d{10}) 00000 n $/gm)].map(m => +m[1]);
    assert(pdf.startsWith('xref', xref)); assert.equal(offsets.length, 4 + 2 * pages.length);
    offsets.forEach((o, i) => assert(pdf.startsWith(`${i + 1} 0 obj\n`, o)));
    assert.equal(pdf.split('\xFF\xD8\x01\x02\x03\xFF\xD9').length, 2);
    for (const [, n, body] of pdf.matchAll(/<< \/Length (\d+) >>\nstream\n([\s\S]*?)\nendstream/g)) assert.equal(+n, body.length);
  }
  assert.match((await buildPdf(jpeg, 1, 1, onePage(30 * cm, 40 * cm)).text()), /MediaBox \[0 0 850\.394 1133\.858\]/);
  // a sheet shows 19 x 27.7 cm, 1 cm of it again on the next
  for (const [w, h, n] of [[10, 15, 1], [19, 27.7, 1], [27.7, 19, 1], [19.1, 27.7, 2], [37, 27.7, 2], [30, 40, 4]]) assert.equal(a4Sheets(w * cm, h * cm).length, n, `${w} x ${h}`);
}

// marked areas show more of the main picture: fully in the middle, nothing outside, a soft rim, overlapping ones do not add up
{
  const a = { x: 0.5, y: 0.5, rx: 0.2, ry: 0.3 }, m = c.areaWeights([a, a], 40, 20);
  assert.equal(m[10 * 40 + 20], 1); assert.equal(m[0], 0); assert(m.some(v => v > 0 && v < 1) && m.every(v => v <= 1));
  assert(c.areaWeights([], 4, 4).every(v => v === 0));
}

// finer show-through: whole multiple of SUB, about 400 fields; boost keeps flat areas, widens an edge, stays in range
{
  for (const [cols, rows] of [[20, 15], [10, 40], [50, 30], [150, 100]]) assert.equal(c.traceSub(cols, rows) % c.SUB, 0);
  assert.equal(c.traceSub(20, 15), 20); assert.equal(c.traceSub(150, 100), c.SUB);
  const flat = new Float32Array(40 * 20 * 3).fill(90); near([...c.boostDetail(flat, 40, 20)], [...flat], 0.01);
  const edge = flat.map((_, i) => Math.floor(i / 3) % 40 < 20 ? 100 : 150), out = c.boostDetail(edge, 40, 20);
  assert(out[19 * 3] < 100 && out[20 * 3] > 150); near([out[0], out[39 * 3]], [100, 150], 0.01);
  assert(c.boostDetail(edge, 40, 20, 50).every(v => v >= 0 && v <= 255));
  near([...c.shrinkMeans(Float32Array.from([0, 0, 0, 4, 4, 4, 8, 8, 8, 12, 12, 12]), 2, 2, 2)], [6, 6, 6], 0.01);
}

// ZIP: stored, deflated and ZIP64 entries; skips metadata, rejects garbage
{
  const u = (n, v) => { const b = Buffer.alloc(n); n === 8 ? b.writeBigUInt64LE(BigInt(v)) : b.writeUIntLE(v, 0, n); return b; };
  const local = [], central = []; let pos = 0;
  const add = (name, text, { deflate = false, big = false } = {}) => {
    const n = Buffer.from(name), body = deflate ? deflateRawSync(text) : Buffer.from(text), m = deflate ? 8 : 0, max = 0xFFFFFFFF;
    const l = Buffer.concat([u(4, 0x04034b50), u(4, 0), u(2, m), u(16 - 8, 0), u(4, body.length), u(4, text.length), u(2, n.length), u(2, 3), n, Buffer.from('xyz'), body]);
    const extra = big ? Buffer.concat([u(2, 1), u(2, 24), u(8, text.length), u(8, body.length), u(8, pos)]) : Buffer.alloc(0);
    central.push(Buffer.concat([u(4, 0x02014b50), u(4, 0), u(2, 0), u(2, m), u(8, 0), u(4, big ? max : body.length), u(4, big ? max : text.length), u(2, n.length), u(2, extra.length), u(2, 0), u(8, 0), u(4, big ? max : pos), n, extra]));
    local.push(l); pos += l.length;
  };
  add('Album/a.JPG', 'stored'); add('Album/ü.png', 'deflated '.repeat(50), { deflate: true }); add('b.webp', 'zip64', { big: true });
  add('Album/a.JPG.json', '{}'); add('__MACOSX/._a.jpg', 'meta'); add('film.mp4', 'video'); add('c.DNG', 'raw');
  const dir = Buffer.concat(central), end = (size, at) => Buffer.concat([u(4, 0x06054b50), u(8, 0), u(4, size), u(4, at), u(2, 5), Buffer.from('hello')]);
  const end64 = Buffer.concat([u(4, 0x06064b50), u(8, 44), Buffer.alloc(28), u(8, dir.length), u(8, pos), u(4, 0x07064b50), u(4, 0), u(8, pos + dir.length), u(4, 1)]);
  for (const parts of [[...local, dir, end(dir.length, pos)], [...local, dir, end64, end(0xFFFFFFFF, 0xFFFFFFFF)]]) {
    const list = await listZipImages(new Blob(parts));
    assert.deepEqual(list.map(f => f.name), ['a.JPG', 'ü.png', 'b.webp', 'c.DNG']);
    assert.deepEqual(await Promise.all(list.map(async f => (await f.open()).text())), ['stored', 'deflated '.repeat(50), 'zip64', 'raw']);
  }
  await assert.rejects(listZipImages(new Blob(['nope'])));
}

// HEIC: test.heic is og.png at 160 x 84, dark blue in the top left corner
{
  const lib = await libheif(), bytes = new Uint8Array(readFileSync(new URL('test.heic', import.meta.url)));
  assert(isHeic(bytes)); assert(!isHeic(Uint8Array.of(0xFF, 0xD8, 0xFF, 0xE0))); assert(!isHeic(new TextEncoder().encode('\0\0\0\x18ftypavif')));
  const { data, width, height } = await decodeHeic(lib, bytes);
  assert.deepEqual([width, height, data.length, data[3]], [160, 84, 160 * 84 * 4, 255]);
  near([...data.slice(0, 3)], [21, 36, 91], 6);
  await assert.rejects(decodeHeic(lib, bytes.slice(0, 2000)));
}

// HTML file: valid script that needs nothing from the app, texts and data can't break out, no network
{
  const evil = '</script><img src=x onerror="1">', words = Object.fromEntries(['title', 'hint', 'zoomIn', 'zoomOut', 'all', 'close'].map(k => [k, evil]));
  const page = await viewerPage({ base: 'data:,', w: 1, h: 1, tile: 1, aspect: 1, tiles: [], photos: [evil], text: null, layers: [] }, words, 'en', 'ltr').text();
  assert.equal(page.match(/<\/script>/g).length, 1); assert(!page.includes('<img src=x'));
  new Function(page.match(/<script>([\s\S]*)<\/script>/)[1]); // parses
  assert.match(page, /default-src 'none'; img-src data:;/); assert(!/https?:/.test(page));
  assert.deepEqual([photoSide(20), photoSide(600), photoSide(9000)], [512, 256, 256]);
}

// stones: every style covers the sheet without overlaps, and repeats itself exactly, or preview and export would differ
{
  const { layStones, STYLES, area } = await import('./stones.js'), w = 300, h = 220, rgb = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) rgb.set(Math.hypot(x - 150, y - 110) < 60 ? [210, 130, 90] : [50, 90, 160], (y * w + x) * 3);
  for (const style of Object.keys(STYLES)) for (const areas of [[], [{ x: 0.5, y: 0.5, rx: 0.2, ry: 0.25 }]]) {
    const task = { rgb, w, h, style, count: 25, joint: 0, areas, div: areas.length ? 2 : 1, seed: 3 }, m = layStones(task), n = m.start.length - 1, seen = new Uint8Array(w * h);
    assert.deepEqual(layStones(task), m, style); assert.equal(m.own.length, n * 3); assert.equal(m.dyed.length, n * 3); assert(m.points.every(Number.isFinite), style);
    for (let i = 0; i < n; i++) {
      const p = m.points.slice(m.start[i], m.start[i + 1]), turn = Math.sign(area(p)), xs = p.filter((_, k) => k % 2 === 0), ys = p.filter((_, k) => k % 2);
      for (let y = Math.max(0, Math.floor(Math.min(...ys))); y < Math.min(h, Math.max(...ys)); y++) for (let x = Math.max(0, Math.floor(Math.min(...xs))); x < Math.min(w, Math.max(...xs)); x++) {
        let inside = true;
        for (let k = 0; k < p.length && inside; k += 2) { const j = (k + 2) % p.length; inside = ((p[j] - p[k]) * (y + 0.5 - p[k + 1]) - (p[j + 1] - p[k + 1]) * (x + 0.5 - p[k])) * turn > 1e-2; }
        if (inside) seen[y * w + x]++;
      }
    }
    const bare = seen.filter(v => !v).length / seen.length, twice = seen.filter(v => v > 1).length / seen.length;
    assert(bare < 0.1 && twice < 0.01, `${style}: ${bare} bare, ${twice} covered twice`);
    if (STYLES[style].part) assert.equal(n, m.cols * m.rows, `${style}: whole parts of one size`);
    else if (areas.length) assert(n > layStones({ ...task, areas: [], div: 1 }).start.length - 1, `${style}: smaller stones in marked areas`);
  }
}

// building plan: every stone counted once under a colour that can be bought, its number on a sheet, digits only in the PDF's own font
{
  const { layStones, coloursOf, STYLES } = await import('./stones.js'), { nameOf, planOf, planPages } = await import('./plan.js'), en = (await import('./lang/en.js')).default;
  const w = 200, h = 150, rgb = Float32Array.from({ length: w * h * 3 }, (_, i) => (i * 7 + Math.floor(i / 900) * 31) % 256), names = en.colourNames.split(',').map(v => v.trim());
  for (const style of ['roman', 'klimt', 'bricks', 'stitch']) {
    const m = layStones({ rgb, w, h, style, count: 20 }), plan = planOf(m, 0.75), n = m.start.length - 1;
    assert.equal(plan.colours.reduce((s, c) => s + c.count, 0), n); assert(plan.colours.every((c, i, all) => c.count > 0 && (!i || all[i - 1].count >= c.count)));
    plan.colours.forEach((c, i) => assert.equal(plan.of.filter(p => p === i).length, c.count)); assert(plan.colours.every(c => coloursOf(style).some(v => String(v) === String(c.rgb))));
    if (STYLES[style].part) assert.deepEqual([...m.own], plan.of.flatMap(p => plan.colours[p].rgb), 'parts look exactly like the plan');
    const one = planPages(m, plan, 400, 300), many = planPages(m, plan, 2000, 1500), digits = pages => pages.flatMap(p => p.draw.match(/\(\d+\) Tj/g) ?? []).length;
    assert.equal(one.length, 1); assert.equal(digits(one), n); assert(many.length > 1 && digits(many) >= n); assert(!/NaN|Infinity|e-/.test(one[0].draw + many.map(p => p.draw).join()));
  }
  const say = c => { const [i, l] = nameOf(c); return `${names[i]} ${l}`; };
  assert.deepEqual([[255, 255, 255], [20, 20, 20], [201, 26, 9], [0, 85, 191], [10, 52, 99], [159, 195, 233], [124, 80, 58], [228, 205, 158], [242, 205, 55]].map(say), ['White 0', 'Black 0', 'Red 0', 'Blue 0', 'Blue -1', 'Blue 1', 'Brown 0', 'Beige 0', 'Yellow 0']);
  for (const style of Object.keys(STYLES)) for (const c of coloursOf(style)) assert(names[nameOf(c)[0]], `${style} ${c}`);
}

// crafts: every style leads to one, all texts exist, times grow with the pieces, advice on size only for stones cut by hand
{
  const { CRAFTS, craftOf, fewerStones, hoursOf, stepsOf } = await import('./craft.js'), { STYLES } = await import('./stones.js'), en = (await import('./lang/en.js')).default;
  assert.deepEqual([undefined, 'beads', 'pool', 'klimt', 'glass'].map(craftOf), ['photo', 'beads', 'pool', 'stones', 'stones']);
  for (const [craft, { name, level }] of Object.entries(CRAFTS)) for (const key of [name, `need_${craft}`, `tip_${craft}`, ...stepsOf(craft)]) assert(en[key] && level < 4, key);
  for (const l of Object.keys((await import('./i18n.js')).LANGS)) assert.equal((await import(`./lang/${l}.js`)).default.craftLevels.split(',').length, 4, l);
  for (const craft of Object.keys(CRAFTS)) for (const n of [1, 500, 30000]) { const [a, b] = hoursOf(craft, n); assert(a >= 1 && b > a); }
  assert.deepEqual(hoursOf('stitch', 4800), [32, 48]);
  assert.equal(fewerStones('roman', 80, 40), 40); assert.equal(fewerStones('roman', 40, 40), 0); assert.equal(fewerStones('beads', 200, 40), 0); assert.equal(fewerStones('pool', 20, 10), 0);
  for (const style of Object.keys(STYLES)) for (const width of [10, 40, 118]) { const n = fewerStones(style, 200, width); assert(n === 0 || n >= 20 && n < 200); }
}

// hexagons: every point belongs to exactly one, kept photos find theirs again, copies keep their distance
{
  const cols = 9, rows = 8, blocks = c.hexBlocks(cols, rows), W = 900, H = 700, g = { cols, rows, blocks, hex: true };
  assert.equal(blocks.length, 4 * 9 + 4 * 10);
  const hit = new Uint8Array(W * H / 25);
  blocks.forEach((b, i) => {
    const p = c.hexPoints(b, rows, c.cellRect(g, i, W, H));
    for (let y = 2.5, k = 0; y < H; y += 5) for (let x = 2.5; x < W; x += 5, k++) { let inside = true; for (let a = 0; a < p.length && inside; a += 2) { const d = (a + 2) % p.length; inside = (p[d] - p[a]) * (y - p[a + 1]) - (p[d + 1] - p[a + 1]) * (x - p[a]) > 0; } if (inside) hit[k]++; }
    assert.deepEqual(c.hexAt(b[0] + 0.5, b[1] + 0.5, cols, rows), b); assert.deepEqual(c.pinnedBlocks([{ u: (b[0] + 0.5) / cols, v: (b[1] + 0.5) / rows, s: 1 }], cols, rows, true), [b]);
  });
  assert(hit.filter(v => v !== 1).length / hit.length < 0.01, 'no gaps, no overlaps');
  assert.deepEqual(c.placePins([{ u: 0.5, v: 0.5, s: 2 }], cols, rows, true), [], 'one size only');
  const f = c.hexFeatures(new Float32Array(cols * rows * 16 * 3).fill(77), cols, rows, blocks, 4); near([...f], [...f].fill(77), 1e-3);
  const fine = blocks.map(([x, y]) => [2 * x + 1, 2 * y, 2]), a = c.matchTiles(flat(blocks.map(() => 90)), flat(Array.from({ length: 40 }, (_, i) => i * 6)), 2 * cols + 2, 2 * rows, fine, 1, null, { gap: 1, unit: 2 });
  a.forEach((p, i) => a.forEach((q, k) => { if (i < k && p === q) assert(Math.hypot(blocks[i][0] - blocks[k][0], (blocks[i][1] - blocks[k][1]) / c.HEX) > 1.1, 'no copy right next to another'); }));
}

// own outline: dark on light with a light spot inside, or by transparency; an empty picture has none
{
  const w = 60, h = 40, make = at => { const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d.set(at(x, y), (y * w + x) * 4); return d; }, disc = (x, y, r) => Math.hypot(x - 30, y - 20) < r;
  const dark = c.figure(make((x, y) => disc(x, y, 5) ? [250, 250, 250, 255] : disc(x, y, 12) ? [30, 30, 40, 255] : [245, 245, 240, 255]), w, h);
  assert.equal(dark.alpha[20 * w + 30], 255); assert.equal(dark.alpha[0], 0); near([dark.x, dark.y, dark.w, dark.h], [19, 9, 23, 23]);
  assert.equal(c.figure(make((x, y) => disc(x, y, 12) ? [255, 255, 255, 255] : [0, 0, 0, 0]), w, h).w, 23); assert.equal(c.figure(make(() => [200, 200, 200, 255]), w, h), null);
}

// video: each view lies inside the ones further out, ends with the whole sheet, and stays on it; joined tiles lose none
{
  const { piecesOf, videoSize, viewAt } = await import('./video.js');
  for (const [x, y] of [[0.5, 0.5], [0, 1], [0.8, 0.3]]) for (const [near, far] of [[40, 32], [16, 8], [2, 1]]) {
    const a = viewAt(near, 40, x, y), b = viewAt(far, 40, x, y);
    for (const k of [0, 1]) assert(a[k] >= b[k] - 1e-9 && a[k] + 1 / near <= b[k] + 1 / far + 1e-9 && b[k] >= -1e-9 && b[k] + 1 / far <= 1 + 1e-9);
  }
  near(viewAt(1, 40, 0.8, 0.3), [0, 0], 1e-9); assert.deepEqual([videoSize(3000, 4000), videoSize(1920, 1080), videoSize(5000, 1000)], [[1080, 1440], [1920, 1080], [1920, 384]]);
  const tiles = Array.from({ length: 5000 }, (_, i) => { const x = i % 100, y = Math.floor(i / 100); return [x, y, x + 1, y, x + 1, y + 1, x, y + 1]; }), joined = piecesOf(tiles, 100, 50, 300);
  assert(joined.length <= 330); assert.equal(joined.flatMap(p => p.tiles).length, 5000); assert.equal(piecesOf(tiles.slice(0, 200), 100, 2, 300).length, 200);
}

// every language has every text
{
  const { LANGS } = await import('./i18n.js'), keys = async l => Object.keys((await import(`./lang/${l}.js`)).default).sort(), en = await keys('en');
  for (const l of Object.keys(LANGS)) { assert.deepEqual(await keys(l), en, l); assert.equal((await import(`./lang/${l}.js`)).default.colourNames.split(',').length, 13, l); }
}

// comments: checked, held back until approved, newest first, page by page
{
  const { default: api, check } = await import('./comments-api/index.js'), { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(':memory:'); db.exec(readFileSync(new URL('comments-api/schema.sql', import.meta.url), 'utf8'));
  const prepare = (sql, args = []) => ({ bind: (...a) => prepare(sql, a), all: async () => ({ results: db.prepare(sql).all(...args) }), first: async () => db.prepare(sql).get(...args), run: async () => db.prepare(sql).run(...args) });
  let free = true;
  const site = 'https://maierhoferl.github.io', own = 'https://mosaic.example', env = { ALLOWED_ORIGINS: `${site} ${own}`, DB: { prepare }, LIMIT: { limit: async () => ({ success: free }) } };
  const good = { name: ' Mo\u202esaic ', text: 'A <b>cat</b>\r\nfor Mum', stars: 5, lang: 'de' };
  const post = (d, origin = site) => { const body = JSON.stringify(d); return api.fetch(new Request('https://x/comments', { method: 'POST', body, headers: { origin, 'content-length': Buffer.byteLength(body) } }), env); };
  const get = async (q = '') => (await api.fetch(new Request(`https://x/comments${q}`), env)).json();
  assert.deepEqual(check(good), { name: 'Mosaic', text: 'A <b>cat</b>\nfor Mum', stars: 5, lang: 'de' });
  for (const bad of [{ stars: 0 }, { stars: 6 }, { stars: 4.5 }, { stars: '5' }, { name: ' ' }, { name: 'x'.repeat(41) }, { text: '' }, { text: 'x'.repeat(1001) }, { text: 7 }]) assert.equal((await post({ ...good, ...bad })).status, 400, JSON.stringify(bad));
  assert.equal(check(null), null); assert.equal((await post(good, 'https://evil.example')).status, 403); assert.equal((await post(good, '')).status, 403);
  assert.equal((await post({ ...good, website: 'spam' }, own)).headers.get('access-control-allow-origin'), own); assert.equal((await post({ ...good, text: 'x'.repeat(10001) })).status, 413);
  assert.equal((await post({ ...good, website: 'spam' })).status, 201); assert.equal(db.prepare('SELECT COUNT(*) AS n FROM comments').get().n, 0, 'decoy field');
  for (let i = 0; i < 25; i++) assert.equal((await post({ ...good, stars: i % 2 ? 5 : 4 })).status, 201);
  assert.deepEqual(await get(), { count: 0, average: null, comments: [], more: false }, 'nothing shows before approval');
  db.exec('UPDATE comments SET approved = 1 WHERE id < 25');
  const one = await get(), two = await get(`?before=${one.comments.at(-1).id}`);
  assert.equal(one.count, 24); assert.equal(one.average, 4.5); assert(one.more && !two.more); assert.deepEqual([...one.comments, ...two.comments].map(d => d.id), Array.from({ length: 24 }, (_, i) => 24 - i));
  assert(!('approved' in one.comments[0])); free = false; assert.equal((await post(good)).status, 429);

  // the mail to the owner and the page behind its link
  free = true; const mails = [], jobs = [], ctx = { waitUntil: p => jobs.push(p) };
  const send = async (d, EMAIL = { send: async m => { mails.push(m); } }) => {
    const body = JSON.stringify(d), req = new Request('https://x/comments', { method: 'POST', body, headers: { origin: site, 'content-length': Buffer.byteLength(body) } });
    const res = await api.fetch(req, { ...env, EMAIL, MAIL_FROM: 'a@x', MAIL_TO: 'b@x', REVIEW_KEY: 'k' }, ctx); await Promise.all(jobs); return res.status;
  };
  const open = (link, action) => api.fetch(new Request(link, action && { method: 'POST', body: new URLSearchParams({ action }) }), { ...env, REVIEW_KEY: 'k' });
  const state = id => db.prepare('SELECT approved FROM comments WHERE id = ?').get(id)?.approved;
  assert.equal(await send({ ...good, website: 'spam' }), 201); assert.equal(mails.length, 0, 'no mail for spam');
  assert.equal(await send(good), 201); assert.equal(mails.length, 1); assert.equal(mails[0].to, 'b@x');
  const link = mails[0].text.match(/https:\S+/)[0], id = Number(new URL(link).searchParams.get('id'));
  const html = await (await open(link)).text(); assert(!html.includes('<b>cat') && html.includes('&#60;b&#62;cat')); assert.equal(state(id), 0, 'opening the link changes nothing');
  for (const bad of [link.replace(`id=${id}`, 'id=1'), link.slice(0, -1), link.replace(/key=.*/, ''), link.replace(/key=.*/, `key=${'0'.repeat(64)}`)]) assert.equal((await open(bad, 'delete')).status, 403, bad);
  assert.equal((await api.fetch(new Request(link), env)).status, 403, 'closed without a secret');
  assert.equal((await open(link, 'x')).status, 400); assert.equal(state(id), 0); assert.equal(state(1), 1);
  assert.equal((await open(link, 'publish')).status, 200); assert.equal(state(id), 1);
  assert.equal((await open(link, 'delete')).status, 200); assert.equal(state(id), undefined); assert.equal((await open(link)).status, 404);
  const { error } = console; console.error = () => {};
  const count = () => db.prepare('SELECT COUNT(*) AS n FROM comments').get().n, before = count();
  assert.equal(await send(good, { send: async () => { throw new Error('down'); } }), 201); assert.equal(count(), before + 1, 'kept although the mail failed'); console.error = error;
}

// generated pages are up to date
for (const [path, content] of await pages()) assert(readFileSync(new URL(path, import.meta.url), 'utf8') === content, `${path} is outdated, run: node pages.mjs`);

// landing pages: every link and picture leads somewhere, buttons open a kind of mosaic the app knows
{
  const out = new Map(await pages()), links = readFileSync(new URL('app.js', import.meta.url), 'utf8').match(/const LINKS = \{[\s\S]*?\n\};/)[0];
  const landing = [...out].filter(([, html]) => html.includes('<body class="landing">')); assert.equal(landing.length, 8);
  for (const [path, html] of [...landing, ['index.html', out.get('index.html')], ['de/index.html', out.get('de/index.html')]]) for (const [, link] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const url = new URL(link, `https://x/${path}`); if (url.host !== 'x') continue;
    const file = url.pathname.slice(1).replace(/(^|\/)$/, '$1index.html'); assert(existsSync(new URL(file, import.meta.url)), `${path}: ${link}`);
    if (url.hash) assert(links.includes(`${url.hash.slice(1)}: {`), `${path}: ${link}`);
  }
}
console.log('ok');
