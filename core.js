// Pure logic, no DOM: used by app.js, guide.js, worker.js and test.mjs.

export const SUB = 4; // each tile is compared on a SUB x SUB grid
export const FEAT = SUB * SUB * 3; // RGB means per tile

export const luma = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
const clamp = v => Math.min(255, Math.max(0, v));

/** Largest rect of the given aspect, shrunk by zoom. cx and cy (0..1) place its centre, as far as it stays inside. */
export function coverCrop(w, h, aspect, cx = 0.5, cy = 0.5, zoom = 1) {
  const cw = Math.min(w, h * aspect) / zoom, ch = Math.min(h, w / aspect) / zoom;
  const at = (c, size, part) => Math.min(size - part, Math.max(0, c * size - part / 2));
  return { x: at(cx, w, cw), y: at(cy, h, ch), w: cw, h: ch };
}

/** How much there is to see per column and per row of a photo (BINS each): edges count, more so in colours that stand out. */
export function detailProfile(data, w, h) {
  const BINS = 32, cols = new Float32Array(BINS), rows = new Float32Array(BINS), mean = boxMeans(data, w, h, { x: 0, y: 0, w, h }, 1, 1);
  const l = p => luma(data[p], data[p + 1], data[p + 2]);
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
    const p = (y * w + x) * 4, edge = Math.abs(l(p) - l(p + 4)) + Math.abs(l(p) - l(p + w * 4));
    const v = edge * (30 + Math.hypot(data[p] - mean[0], data[p + 1] - mean[1], data[p + 2] - mean[2]));
    cols[Math.floor(x * BINS / w)] += v; rows[Math.floor(y * BINS / h)] += v;
  }
  return { cols, rows };
}

/**
 * Centre for coverCrop() that keeps the faces, or else the most detail, in the picture. focus: { faces, cols, rows }, faces as
 * [left, top, right, bottom] in fractions. As much of all faces as possible stays in, and large ones count for more.
 */
export function aimAt({ faces, cols, rows }, w, h, aspect) {
  const c = coverCrop(w, h, aspect), pw = c.w / w, ph = c.h / h;
  if (faces.length) {
    const area = f => (f[2] - f[0]) * (f[3] - f[1]), all = faces.reduce((s, f) => s + area(f), 0);
    const along = (k, part) => { // the crop fills the photo in one direction, so only the other one is open
      const middle = faces.reduce((s, f) => s + area(f) * (f[k] + f[k + 2]) / 2, 0) / all; let at = 0.5, top = -Infinity;
      for (let i = 0; i <= 100; i++) {
        const from = i / 100 * (1 - part);
        const seen = faces.reduce((s, f) => s + area(f) * (Math.max(0, Math.min(f[k + 2], from + part) - Math.max(f[k], from)) / (f[k + 2] - f[k])) ** 2, 0) / all; // squared: rather one whole face than two halves
        const score = seen - 0.02 * Math.abs(from + part / 2 - middle); // equally good: faces in the middle
        if (score > top + 1e-9) { top = score; at = from + part / 2; }
      }
      return at;
    };
    return { x: along(0, pw), y: along(1, ph) };
  }
  const best = (profile, part) => {
    const n = profile.length, total = profile.reduce((a, b) => a + b, 0);
    if (!total || part > 0.999) return 0.5;
    const upTo = v => { let sum = 0; for (let i = 0; i < n; i++) sum += profile[i] * Math.min(1, Math.max(0, v * n - i)); return sum / total; };
    let at = 0.5, top = -1;
    for (let i = 0; i <= 40; i++) {
      const from = i / 40 * (1 - part), score = upTo(from + part) - upTo(from) - 0.05 * Math.abs(i / 20 - 1); // in doubt the middle
      if (score > top + 1e-9) { top = score; at = from + part / 2; }
    }
    return at;
  };
  return { x: best(cols, pw), y: best(rows, ph) };
}

/**
 * The figure in a picture (RGBA) as opacity per pixel, for a shape of one's own: what is not transparent, or else all that cannot be
 * reached from the edge through the background's colour. Returns { alpha, x, y, w, h } with the box around it, null if nothing stands out.
 */
export function figure(data, w, h) {
  const n = w * h, alpha = new Uint8ClampedArray(n); let clear = 0;
  for (let i = 0; i < n; i++) if (data[i * 4 + 3] < 128) clear++;
  if (clear > n / 100) for (let i = 0; i < n; i++) alpha[i] = data[i * 4 + 3];
  else {
    const rim = [], back = [0, 1, 2].map(() => 0), out = new Uint8Array(n);
    for (let x = 0; x < w; x++) rim.push(x, (h - 1) * w + x);
    for (let y = 0; y < h; y++) rim.push(y * w, y * w + w - 1);
    for (const c of [0, 1, 2]) back[c] = rim.map(p => data[p * 4 + c]).sort((a, b) => a - b)[rim.length >> 1]; // median: the figure may touch the edge
    const queue = [], add = p => { if (!out[p] && Math.hypot(...back.map((v, c) => data[p * 4 + c] - v)) < 60) { out[p] = 1; queue.push(p); } };
    rim.forEach(add);
    for (let i = 0; i < queue.length; i++) { const p = queue[i], x = p % w; if (x) add(p - 1); if (x < w - 1) add(p + 1); if (p >= w) add(p - w); if (p < n - w) add(p + w); }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { // mean of 3 x 3, so the outline is not jagged
      let sum = 0, all = 0;
      for (let v = Math.max(0, y - 1); v <= Math.min(h - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(w - 1, x + 1); u++) { sum += 1 - out[v * w + u]; all++; }
      alpha[y * w + x] = 255 * sum / all;
    }
  }
  let x0 = w, y0 = h, x1 = -1, y1 = -1, solid = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (alpha[y * w + x] >= 128) { solid++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return solid < n / 200 || solid > n * 0.98 ? null : { alpha, x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** Whole tiles only: tile height bends slightly so rows fill the sheet exactly. */
export function gridFor(W, H, cols, aspect) {
  const rows = Math.max(1, Math.round(H / (W / cols / aspect)));
  return { W, H, cols, rows, aspect: (W / cols) / (H / rows) };
}

/** Mean RGB of gx*gy boxes inside a rect of RGBA pixel data. */
export function boxMeans(data, w, h, rect, gx, gy) {
  const out = new Float32Array(gx * gy * 3);
  for (let j = 0, o = 0; j < gy; j++) {
    const y0 = Math.min(h - 1, Math.floor(rect.y + rect.h * j / gy));
    const y1 = Math.min(h, Math.max(y0 + 1, Math.floor(rect.y + rect.h * (j + 1) / gy)));
    for (let i = 0; i < gx; i++, o += 3) {
      const x0 = Math.min(w - 1, Math.floor(rect.x + rect.w * i / gx));
      const x1 = Math.min(w, Math.max(x0 + 1, Math.floor(rect.x + rect.w * (i + 1) / gx)));
      let r = 0, g = 0, b = 0;
      for (let y = y0; y < y1; y++) for (let x = x0, p = (y * w + x0) * 4; x < x1; x++, p += 4) {
        r += data[p]; g += data[p + 1]; b += data[p + 2];
      }
      const n = (x1 - x0) * (y1 - y0);
      out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n;
    }
  }
  return out;
}

/**
 * Cover the grid with square blocks [x, y, size], measured in base tiles.
 * share is the area (0..1) given to sizes above 1. Large blocks prefer calm parts of the
 * main picture, so edges and faces keep the fine tiles. means may be null (no main picture yet).
 * pinned blocks are placed first and do not count toward share. locked ones do: they came from this
 * layout and only have to stay, so nothing else moves because of them.
 */
export function layoutBlocks(means, cols, rows, sizes, share, seed = 1, pinned = [], locked = []) {
  const rand = rng(seed), taken = new Uint8Array(cols * rows), blocks = [], w = cols * SUB;
  const large = sizes.filter(s => s > 1 && s <= cols && s <= rows).sort((a, b) => b - a);
  for (const [x, y, s] of [...pinned, ...locked]) {
    for (let j = y; j < y + s; j++) taken.fill(1, j * cols + x, j * cols + x + s);
    blocks.push([x, y, s]);
  }
  let quota = share * cols * rows;
  large.forEach((s, k) => {
    const spots = [];
    for (let y = 0; y <= rows - s; y++) for (let x = 0; x <= cols - s; x++) {
      let sum = 0, sq = 0;
      const n = (s * SUB) ** 2;
      if (means) for (let j = y * SUB; j < (y + s) * SUB; j++) for (let i = x * SUB; i < (x + s) * SUB; i++) {
        const p = (j * w + i) * 3, l = luma(means[p], means[p + 1], means[p + 2]); sum += l; sq += l * l;
      }
      spots.push([Math.sqrt(Math.max(0, sq / n - (sum / n) ** 2)) + 12 * rand(), x, y]); // jitter: scatter within calm areas
    }
    spots.sort((a, b) => a[0] - b[0]);
    const there = locked.reduce((sum, b) => sum + (b[2] === s ? s * s : 0), 0);
    let left = quota / (large.length - k) - there; // what one size cannot place, the next one gets
    quota -= there;
    next: for (const [, x, y] of spots) {
      if (left < s * s / 2) break;
      for (let j = y; j < y + s; j++) for (let i = x; i < x + s; i++) if (taken[j * cols + i]) continue next;
      for (let j = y; j < y + s; j++) taken.fill(1, j * cols + x, j * cols + x + s);
      blocks.push([x, y, s]); left -= s * s; quota -= s * s;
    }
  });
  taken.forEach((t, i) => { if (!t) blocks.push([i % cols, Math.floor(i / cols), 1]); });
  return blocks;
}

/**
 * How much of every tile the letters fill (0..1), for whole photos: tiles needed to keep a stroke complete count as full, or thin
 * strokes would have gaps. ink: 0..1 per pixel, w x h, 8 pixels per tile. owner: the tile each pixel belongs to, below n.
 */
export function wholeCover(ink, w, h, owner, n) {
  const cover = new Float32Array(n), size = new Float32Array(n), inked = Array.from({ length: n }, () => []), R = 3; // ink this close to a photo needs none of its own
  owner.forEach((o, i) => { size[o]++; cover[o] += ink[i]; if (ink[i] > 0.12) inked[o].push(i); }); // low, hairlines are only faintly there
  cover.forEach((v, o) => { cover[o] = v / Math.max(1, size[o]); });
  const near = i => {
    const x = i % w, y = Math.floor(i / w);
    for (let v = y - R; v <= y + R; v += R) for (let u = x - R; u <= x + R; u += R) if (u >= 0 && v >= 0 && u < w && v < h && cover[owner[v * w + u]] >= 0.5) return true;
    return false;
  };
  for (const o of [...cover.keys()].filter(o => cover[o] < 0.5 && inked[o].length).sort((a, b) => cover[b] - cover[a])) {
    if (inked[o].filter(i => !near(i)).length >= 4) cover[o] = 1;
  }
  return cover;
}

/**
 * Blocks for a word: only where its letters are. cover says how much of each base tile they fill (0..1). whole: photos are not cut
 * at the letters' edges, so a tile has to be mostly inside, and a large block with all of its tiles. Otherwise every tile touched counts.
 */
export function wordBlocks(cover, cols, rows, whole, sizes, share, seed = 1, pinned = [], locked = []) {
  const inside = Array.from(cover, v => whole ? v >= 0.5 : v > 0), taken = new Uint8Array(cols * rows);
  const cells = ([x, y, s]) => Array.from({ length: s * s }, (_, i) => (y + Math.floor(i / s)) * cols + x + i % s);
  const fits = b => cells(b)[whole ? 'every' : 'some'](i => inside[i]), [pins, locks] = [pinned.filter(fits), locked.filter(fits)];
  for (const b of [...pins, ...locks]) for (const i of cells(b)) taken[i] = 1;
  const outside = []; // taken by empty tiles, so no block lands there
  inside.forEach((v, i) => { if (!v && !taken[i]) outside.push([i % cols, Math.floor(i / cols), 1]); });
  const empty = new Set(outside.map(String)), part = 1 - outside.length / (cols * rows);
  return layoutBlocks(null, cols, rows, sizes, share * part, seed, [...pins, ...outside], locks).filter(b => !empty.has(String(b)));
}

/**
 * Split the blocks that touch a marked area (centre x, y and radii rx, ry as fractions of the sheet) down to 1 / div of a
 * tile: 1, 2 or 4. Those in whole stay, someone chose them.
 */
export function splitBlocks(blocks, cols, rows, areas, div, whole = []) {
  if (div === 1) return blocks;
  const stay = new Set(whole.map(String)), out = [], nearest = (v, from, s) => Math.min(from + s, Math.max(from, v));
  const touched = (x, y, s) => areas.some(a => Math.hypot((nearest(a.x * cols, x, s) / cols - a.x) / a.rx, (nearest(a.y * rows, y, s) / rows - a.y) / a.ry) < 1);
  const add = (x, y, s) => {
    if (s * div <= 1 || !touched(x, y, s)) return out.push([x, y, s]);
    const part = s > 1 ? 1 : s / 2;
    for (let j = 0; j < s; j += part) for (let i = 0; i < s; i += part) add(x + i, y + j, part);
  };
  for (const b of blocks) if (stay.has(String(b))) out.push(b); else add(...b);
  return out;
}

// ---------- hexagons ----------
// Upright ones in rows. A tile is a block [x, y, 1] like a square one, but every other row starts half a tile further left, and its
// tips reach a sixth of a row into the rows above and below. In the first and last row the outer end is flat, or gaps would show.

/** Row spacing of regular hexagons: width / spacing. */
export const HEX = 2 / Math.sqrt(3);

export function hexBlocks(cols, rows) {
  const out = [];
  for (let y = 0; y < rows; y++) for (let x = y % 2 ? -0.5 : 0; x < cols; x++) out.push([x, y, 1]);
  return out;
}

/** The hexagon at a point of the grid: the one with the closest centre. */
export function hexAt(x, y, cols, rows) {
  let best = null, bestD = Infinity;
  for (let j = Math.max(0, Math.floor(y) - 1); j <= Math.min(rows - 1, Math.floor(y) + 1); j++) {
    const o = j % 2 / 2, i = Math.min(cols - 1 + 2 * o, Math.max(0, Math.round(x - 0.5 + o))) - o, d = (i + 0.5 - x) ** 2 + ((j + 0.5 - y) / HEX) ** 2;
    if (d < bestD) { bestD = d; best = [i, j, 1]; }
  }
  return best;
}

/** Corners x, y, x, y ... of a hexagon in the rect cellRect() gives for it. */
export function hexPoints([, y], rows, [l, t, w, h]) {
  const r = l + w, b = t + h, m = l + w / 2, q = h / 4;
  return [...y ? [l, t + q, m, t, r, t + q] : [l, t, r, t], ...y < rows - 1 ? [r, b - q, m, b, l, b - q] : [r, b, l, b]];
}
export function polygon(path, points) {
  for (let i = 0; i < points.length; i += 2) path[i ? 'lineTo' : 'moveTo'](points[i], points[i + 1]);
  path.closePath();
}

/** blockFeatures() for hexagons: FEAT values of the rect around each, from a mean grid with per x per fields per tile. */
export function hexFeatures(means, cols, rows, blocks, per) {
  const out = new Float32Array(blocks.length * FEAT), w = cols * per, h = rows * per, N = 3 * SUB, field = (v, n) => Math.min(n - 1, Math.max(0, Math.floor(v * per)));
  blocks.forEach(([bx, by], b) => {
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const src = (field(by - 1 / 6 + (j + 0.5) / N * 4 / 3, h) * w + field(bx + (i + 0.5) / N, w)) * 3, dst = b * FEAT + (Math.floor(j / 3) * SUB + Math.floor(i / 3)) * 3;
      for (let c = 0; c < 3; c++) out[dst + c] += means[src + c] / 9;
    }
  });
  return out;
}

export const overlaps = ([x, y, s], [u, v, t]) => x < u + t && u < x + s && y < v + t && v < y + s;

/**
 * Hand-placed blocks are stored as { u, v, s } with their centre as a fraction of the sheet, so they
 * survive a change of grid. Where the current grid makes them collide, the newest one shows.
 * photo is the id of a photo that has to stay there. auto marks blocks that exist only for that photo.
 * hex: the tiles are hexagons, which only come in one size.
 */
export function placePins(pins, cols, rows, hex = false) {
  const out = [];
  for (const pin of [...pins].reverse()) {
    const { u, v, s } = pin;
    if (s > cols || s > rows || hex && s !== 1) continue;
    const step = Math.min(1, s), at = (f, n) => Math.min(n - s, Math.max(0, Math.round((f * n - s / 2) / step) * step));
    const b = hex ? hexAt(u * cols, v * rows, cols, rows) : [at(u, cols), at(v, rows), s];
    if (!out.some(o => overlaps(o.block, b))) out.push({ block: b, pin });
  }
  return out;
}
export const pinnedBlocks = (pins, cols, rows, hex) => placePins(pins, cols, rows, hex).map(p => p.block);

/** Let go of a photo: the block goes with it, unless it was placed by hand. For flatMap. */
export function releasePin(pin) {
  if (!pin.photo) return [pin];
  const { photo, auto, ...rest } = pin;
  return auto ? [] : [rest];
}

/** Turn a mean grid with per x per fields per tile into FEAT values per block. The smallest block needs SUB x SUB fields. */
export function blockFeatures(means, cols, blocks, per = SUB) {
  const out = new Float32Array(blocks.length * FEAT), w = cols * per;
  blocks.forEach(([bx, by, s], b) => {
    const k = s * per / SUB;
    for (let y = 0; y < per * s; y++) for (let x = 0; x < per * s; x++) {
      const src = ((by * per + y) * w + bx * per + x) * 3;
      const dst = b * FEAT + (Math.floor(y / k) * SUB + Math.floor(x / k)) * 3;
      for (let c = 0; c < 3; c++) out[dst + c] += means[src + c] / (k * k);
    }
  });
  return out;
}

export function meanRGB(feat, i) {
  const m = [0, 0, 0];
  for (let k = 0; k < FEAT; k++) m[k % 3] += feat[i * FEAT + k];
  return m.map(v => v / (FEAT / 3));
}

// Light/dark structure inside the tile counts fully, overall brightness only half:
// the brightness correction fixes that afterwards, structure it cannot fix.
const DIM = SUB * SUB + 3;
function descriptors(feat) {
  const n = feat.length / FEAT, out = new Float32Array(n * DIM);
  for (let i = 0; i < n; i++) {
    const [r, g, b] = meanRGB(feat, i), y = luma(r, g, b), o = i * DIM;
    for (let k = 0; k < DIM - 3; k++) {
      const p = i * FEAT + k * 3;
      out[o + k] = (luma(feat[p], feat[p + 1], feat[p + 2]) - y) / SUB;
    }
    out[o + DIM - 3] = y * Math.SQRT1_2; out[o + DIM - 2] = r - y; out[o + DIM - 1] = b - y;
  }
  return out;
}

/** Photo indices for one block, best match first. */
export function rankPhotos(cellFeat, photoFeat, block) {
  const cell = descriptors(cellFeat.subarray(block * FEAT, (block + 1) * FEAT)), photos = descriptors(photoFeat);
  const far = Float32Array.from({ length: photos.length / DIM }, (_, p) => cell.reduce((d, v, k) => d + (v - photos[p * DIM + k]) ** 2, 0));
  return [...far.keys()].sort((a, b) => far[a] - far[b]);
}

export function rng(a) { // mulberry32
  return () => {
    a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/** Tilt direction of a block, -1..1. Depends only on its place and the seed, so preview and export agree. */
export const tiltOf = ([x, y, s], seed) => rng((seed * 1000 + x) * 1000 + y + y % 1 * 4e8 + s * 7e8)() * 2 - 1;

/** How much larger a w x h photo must be drawn to still cover its own tile when turned by angle (radians). */
export const tiltScale = (angle, w, h) => Math.cos(angle) + Math.abs(Math.sin(angle)) * Math.max(w / h, h / w);

/** How far apart copies of a photo must stay; guarantees a free photo for every tile. */
export const repeatRadius = n => Math.min(6, Math.floor((Math.sqrt(n) - 1) / 2));

/**
 * Pick a photo index for every block. Largest first: they are the most visible, and it keeps
 * the repeatRadius guarantee valid for mixed sizes. keep holds photos that must stay (-1 = free).
 * gap: free tiles between copies of a photo. If there are too few photos for it, copies lie as far apart as possible.
 * max: most uses per photo. If there are too few photos for it, all of them get one more use at a time.
 * null leaves either to the program.
 * unit: side of a normal tile, when the grid is finer than that. Distances count in tiles of the size being placed.
 */
export function matchTiles(cellFeat, photoFeat, cols, rows, blocks, seed = 1, keep = null, { gap = null, max = null, unit = 1 } = {}) {
  const cells = descriptors(cellFeat), photos = descriptors(photoFeat);
  const n = photos.length / DIM, total = blocks.length, rand = rng(seed);
  const R = gap ?? repeatRadius(n), cap = max ? Infinity : Math.ceil(total / n * 3);
  let most = max || Infinity;
  const assign = new Int32Array(total), used = new Int32Array(n), near = new Int32Array(n); // near: free tiles to the closest copy, at most R
  const owner = new Int32Array(cols * rows).fill(-1); // photo lying on each base tile
  const order = Int32Array.from({ length: total }, (_, i) => i);
  for (let i = total - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  order.sort((a, b) => blocks[b][2] - blocks[a][2]);

  const put = (c, p) => {
    const [x, y, s] = blocks[c];
    assign[c] = p; used[p]++;
    for (let j = y; j < y + s; j++) owner.fill(p, j * cols + x, j * cols + x + s);
  };
  keep?.forEach((p, c) => { if (p >= 0) put(c, p); });

  for (const c of order) {
    if (keep?.[c] >= 0) continue;
    const [cx, cy, s] = blocks[c], u = Math.min(s, unit), reachable = R * u;
    near.fill(R);
    for (let y = Math.max(0, cy - reachable); y < Math.min(rows, cy + s + reachable); y++)
      for (let x = Math.max(0, cx - reachable); x < Math.min(cols, cx + s + reachable); x++) {
        const p = owner[y * cols + x];
        if (p >= 0) near[p] = Math.min(near[p], Math.max(0, Math.floor((Math.max(cx - x, x - cx - s + 1, cy - y, y - cy - s + 1) - 1) / u))); // 0 also on the same base tile, photos off the grid can share one
      }
    while (used.every(u => u >= most)) most++;
    let reach = 0;
    for (let p = 0; p < n; p++) if (used[p] < most && near[p] > reach) reach = near[p];
    let best = -1, bestD = Infinity, spare = -1, spareD = Infinity;
    for (let p = 0; p < n; p++) {
      if (near[p] < reach || used[p] >= most) continue;
      const over = used[p] >= cap, factor = (1 + 0.5 * used[p] * n / total) * (1 + 0.1 * rand());
      const limit = over ? spareD : bestD;
      let d = 1; // so the usage penalty still separates perfect matches
      for (let k = 0, a = c * DIM, b = p * DIM; k < DIM && d * factor < limit; k++) { const e = cells[a + k] - photos[b + k]; d += e * e; }
      d *= factor;
      if (d >= limit) continue;
      if (over) { spare = p; spareD = d; } else { best = p; bestD = d; }
    }
    put(c, best >= 0 ? best : spare);
  }
  return assign;
}

/**
 * Colours for a 'multiply' and a 'screen' fill that move a tile's mean toward the target.
 * Darkening multiplies, lightening screens, so neither clips the photo's detail.
 */
export function correction(mean, target, brightness, colour) {
  const ym = luma(...mean), yt = luma(...target), y = ym + brightness * (yt - ym);
  const mul = [255, 255, 255], scr = [0, 0, 0];
  for (let c = 0; c < 3; c++) {
    const m = mean[c];
    const lit = y < ym ? m * y / ym : ym >= 255 ? m : 255 - (255 - m) * (255 - y) / (255 - ym);
    const t = clamp(lit + colour * ((target[c] - yt) - (lit - y)));
    if (t < m) mul[c] = Math.round(255 * t / m);
    else if (m < 255) scr[c] = Math.round(255 * (t - m) / (255 - m));
  }
  return { mul, scr };
}

/** Pixel rect of block i on a W x H canvas, for a hexagon the one around it. */
export function cellRect(g, i, W, H) {
  const [x, y, s] = g.blocks[i], tip = g.hex ? 1 / 6 : 0, x0 = Math.round(x * W / g.cols), y0 = Math.round((y - tip) * H / g.rows);
  return [x0, y0, Math.round((x + s) * W / g.cols) - x0, Math.round((y + s + tip) * H / g.rows) - y0];
}

/** The usual crop of a photo, centred on at if given, then five tighter ones: a small tile takes whichever looks most like its spot. */
export const cropsOf = (w, h, aspect, at) => [coverCrop(w, h, aspect, at?.x, at?.y), ...[[0, 0], [1, 0], [0.5, 0.5], [0, 1], [1, 1]].map(([x, y]) => coverCrop(w, h, aspect, x, y, 1.3))];

/** Corners x, y, x, y ... of a tile that lies in a rect, turned around its centre. */
export function turned([x, y, w, h], angle = 0) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([u, v]) => [x + w / 2 + (u * w * c - v * h * s) / 2, y + h / 2 + (u * w * s + v * h * c) / 2]);
}
/** Angle of a block's photo. A block of fitPhotos() brings its own as a fourth number and is not enlarged to close gaps. tilt: most by chance. */
export const angleOf = (block, seed, tilt) => (block[3] ?? 0) + (tilt && tilt * tiltOf(block, seed));

/** Draw every tile that uses photo p. j.at may hold the centre of each photo's crop, j.zoom another part of the photo per block, as fractions, with its mean. Tilted photos are enlarged to cover their own tile, so no gaps appear. */
export function paintPhoto(ctx, j, p, img, iw, ih, W, H, { bright, colour, tilt }) {
  const at = j.at?.[p], usual = coverCrop(iw, ih, j.g.aspect, at?.x, at?.y);
  for (const i of j.cells[p]) {
    let r = cellRect(j.g, i, W, H);
    const z = j.zoom?.[i], s = z ? { x: z.x * iw, y: z.y * ih, w: z.w * iw, h: z.h * ih } : usual;
    const { mul, scr } = correction(z ? z.mean : j.means[p], meanRGB(j.cellFeat, i), bright, colour);
    ctx.save();
    if (tilt || j.g.fit) {
      const [x, y, w, h] = r, angle = angleOf(j.g.blocks[i], j.seed, tilt), k = j.g.fit ? 1 : tiltScale(angle, w, h);
      ctx.translate(x + w / 2, y + h / 2); ctx.rotate(angle);
      r = [-w * k / 2, -h * k / 2, w * k, h * k];
      ctx.shadowColor = '#0008'; ctx.shadowBlur = W / j.g.cols * 0.12 * Math.min(1, j.g.blocks[i][2]);
    }
    if (j.g.hex) { // half a pixel larger all around, or the ground shows between them
      r = [r[0] - 0.5, r[1] - 0.5, r[2] + 1, r[3] + 1]; ctx.beginPath(); polygon(ctx, hexPoints(j.g.blocks[i], j.g.rows, r));
      if (tilt) { ctx.fill(); ctx.shadowColor = 'transparent'; }
      ctx.clip();
    }
    ctx.drawImage(img, s.x, s.y, s.w, s.h, ...r);
    ctx.shadowColor = 'transparent';
    if (Math.min(...mul) < 255) { ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = `rgb(${mul})`; ctx.fillRect(...r); }
    if (Math.max(...scr) > 0) { ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = `rgb(${scr})`; ctx.fillRect(...r); }
    ctx.restore();
  }
}

/** correction() for every field of two RGB mean grids, as RGBA pixels: moves now toward want by strength (0..1). */
export function traceMaps(now, want, strength) {
  const n = now.length / 3, mul = new Uint8ClampedArray(n * 4).fill(255), scr = new Uint8ClampedArray(n * 4).fill(255);
  for (let i = 0; i < n; i++) {
    const m = [now[i * 3], now[i * 3 + 1], now[i * 3 + 2]], c = correction(m, m.map((v, k) => v + strength * (want[i * 3 + k] - v)), 1, 1);
    mul.set(c.mul, i * 4); scr.set(c.scr, i * 4);
  }
  return { mul, scr };
}

/** How many fields per tile the main picture shows through on: at least SUB, about 400 along the long side however few tiles there are. With tiles split by div, enough for SUB in the smallest, too. */
export const traceSub = (cols, rows, div = 1) => { const k = 400 / SUB / div / Math.max(cols, rows); return SUB * div * Math.max(1, div > 1 ? Math.ceil(k) : Math.round(k)); };

/** How far each field of a w x h grid lies inside the marked areas: 1 in the middle, fading to 0 across the rim, so no edge shows. */
export function areaWeights(areas, w, h) {
  const out = new Float32Array(w * h);
  for (const a of areas) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = Math.hypot(((x + 0.5) / w - a.x) / a.rx, ((y + 0.5) / h - a.y) / a.ry), p = y * w + x;
    out[p] = Math.max(out[p], Math.min(1, Math.max(0, (1.15 - d) / 0.3)));
  }
  return out;
}

/** Local contrast on a w x h RGB mean grid: pushes each field away from the brightness around it, so eyes and mouths stand out. */
export function boostDetail(means, w, h, amount = 0.4) {
  const R = Math.max(1, Math.round(Math.max(w, h) / 20)), sum = new Float64Array((w + 1) * (h + 1)), out = new Float32Array(means.length);
  const l = (x, y) => { const p = (y * w + x) * 3; return luma(means[p], means[p + 1], means[p + 2]); };
  for (let y = 0; y < h; y++) for (let x = 0, row = 0; x < w; x++) {
    row += l(x, y); sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.max(0, x - R), x1 = Math.min(w, x + R + 1), y0 = Math.max(0, y - R) * (w + 1), y1 = Math.min(h, y + R + 1) * (w + 1);
    const around = (sum[y1 + x1] - sum[y0 + x1] - sum[y1 + x0] + sum[y0 + x0]) / ((x1 - x0) * (y1 - y0) / (w + 1));
    for (let c = 0, p = (y * w + x) * 3; c < 3; c++) out[p + c] = clamp(means[p + c] + amount * (l(x, y) - around));
  }
  return out;
}

/** Average k x k fields of a w x h RGB mean grid into one. */
export function shrinkMeans(means, w, h, k) {
  const out = new Float32Array(means.length / (k * k));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++)
    out[(Math.floor(y / k) * (w / k) + Math.floor(x / k)) * 3 + c] += means[(y * w + x) * 3 + c] / (k * k);
  return out;
}

/**
 * Let the main picture show through a finished mosaic: a soft correction, so shapes finer than a tile appear while the
 * photos keep their detail. want holds the main picture's means on any whole number of fields per tile. Only the mosaic's
 * coarse tones (SUB x SUB per tile) are replaced; what is finer in the photos stays and the main picture's detail is added.
 * In the marked areas (fractions of the sheet) more (0..1) also replaces the photos' own patterns, which would hide eyes and mouths.
 * Returns the small canvases it laid over the mosaic, as [blend mode, canvas].
 */
export function trace(ctx, { cols, rows }, want, strength, areas = [], more = 0) {
  if (!strength && !(more && areas.length)) return [];
  const { width: W, height: H } = ctx.canvas, sub = Math.sqrt(want.length / 3 / (cols * rows)), w = cols * sub, h = rows * sub, cw = cols * SUB, ch = rows * SUB;
  const make = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d', { willReadFrequently: true }); };
  const k = Math.min(1, 1800 / Math.max(W, H)), small = make(Math.round(W * k), Math.round(H * k)); // print sizes are too large to read back
  const { width: sw, height: sh } = small.canvas;
  small.imageSmoothingQuality = 'high'; small.drawImage(ctx.canvas, 0, 0, sw, sh);
  const { data } = small.getImageData(0, 0, sw, sh), rect = { x: 0, y: 0, w: sw, h: sh };
  const now = boxMeans(data, sw, sh, rect, w, h);
  let goal = want, force = strength;
  if (sub > SUB) {
    const soft = grid => { // the same grid with everything finer than SUB fields per tile smoothed away
      const tones = shrinkMeans(grid, w, h, sub / SUB), px = new Uint8ClampedArray(cw * ch * 4).fill(255), map = make(cw, ch), wide = make(w, h);
      for (let i = 0; i < cw * ch; i++) for (let c = 0; c < 3; c++) px[i * 4 + c] = tones[i * 3 + c];
      map.putImageData(new ImageData(px, cw, ch), 0, 0); wide.drawImage(map.canvas, 0, 0, w, h);
      return wide.getImageData(0, 0, w, h).data;
    };
    const has = soft(now), needs = soft(want), fine = Math.sqrt(strength); // eyes and mouths need more force than the tones
    goal = now.map((v, i) => { const p = Math.floor(i / 3) * 4 + i % 3; return v + strength * (needs[p] - has[p]) + fine * (want[i] - needs[p]); });
    force = 1;
  }
  if (more && areas.length) {
    const inside = areaWeights(areas, w, h);
    goal = now.map((v, i) => { const base = v + force * (goal[i] - v); return base + more * inside[Math.floor(i / 3)] * (want[i] - base); });
    force = 1;
  }
  const maps = traceMaps(now, goal, force);
  const layers = [['multiply', maps.mul], ['screen', maps.scr]].map(([mode, data]) => {
    const map = make(w, h); map.putImageData(new ImageData(data, w, h), 0, 0);
    ctx.globalCompositeOperation = mode; ctx.drawImage(map.canvas, 0, 0, W, H);
    return [mode, map.canvas];
  });
  ctx.globalCompositeOperation = 'source-over';
  return layers;
}

/** 16x16 colour thumbnail as fingerprint: survives resizing and recompression. */
export function fingerprint(data, w, h) {
  const v = boxMeans(data, w, h, { x: 0, y: 0, w, h }, 16, 16);
  let variance = 0; // per channel, so a plain blue picture counts as flat
  for (let c = 0; c < 3; c++) {
    const ch = v.filter((_, i) => i % 3 === c), mean = ch.reduce((a, b) => a + b, 0) / ch.length;
    variance += ch.reduce((a, b) => a + (b - mean) ** 2, 0) / ch.length / 3;
  }
  return { v, aspect: w / h, contrast: Math.sqrt(variance) };
}

/** Only obvious duplicates. Flat images (sky, paper) need a closer match, else they all look alike. */
export function isDuplicate(a, b) {
  if (Math.abs(a.aspect / b.aspect - 1) > 0.03) return false;
  const limit = Math.min(4, Math.max(0.5, 0.15 * Math.min(a.contrast, b.contrast))) * a.v.length;
  let sum = 0;
  for (let i = 0; i < a.v.length; i++) if ((sum += Math.abs(a.v[i] - b.v[i])) > limit) return false;
  return true;
}

/** Given the first 20 bytes of a JPEG, return a new header and how many original bytes it replaces. */
export function jpegDpiHeader(head, dpi) {
  if (head[0] !== 0xFF || head[1] !== 0xD8) throw new Error('not a JPEG');
  const density = [1, dpi >> 8, dpi & 255, dpi >> 8, dpi & 255];
  if (head[2] === 0xFF && head[3] === 0xE0 && head[6] === 0x4A && head[7] === 0x46) {
    const out = head.slice(0, 18); out.set(density, 13); return { header: out, skip: 18 };
  }
  return { header: Uint8Array.from([0xFF, 0xD8, 0xFF, 0xE0, 0, 16, 0x4A, 0x46, 0x49, 0x46, 0, 1, 1, ...density, 0, 0]), skip: 2 };
}

/** PNG chunk with the print resolution. It belongs right behind the first 33 bytes of the file. */
export function pngDpiChunk(dpi) {
  const out = new Uint8Array(21), view = new DataView(out.buffer), perMetre = Math.round(dpi / 0.0254);
  view.setUint32(0, 9); out.set([0x70, 0x48, 0x59, 0x73], 4); // pHYs
  view.setUint32(8, perMetre); view.setUint32(12, perMetre); out[16] = 1;
  let crc = ~0;
  for (const byte of out.subarray(4, 17)) { crc ^= byte; for (let k = 0; k < 8; k++) crc = crc >>> 1 ^ (crc & 1 ? 0xEDB88320 : 0); }
  view.setUint32(17, ~crc); return out;
}
