// Mosaics of coloured stones instead of photos. layStones() turns a picture into polygons, one layout per style, and runs in the
// worker; paintStones() draws them at any size, so preview and export agree. All lengths are in pixels of the picture given.
import { areaWeights, luma, rng } from './core.js?v=55842473';

const hex = s => s.match(/\w\w/g).map(v => parseInt(v, 16)), palette = s => s.split(' ').map(hex);

/**
 * lay: layout below. size: edge of a stone in relation to the setting. palette: colours the stones come in. keep: how much of the
 * picture's brightness survives in them. vary: brightness differences between stones. relief: light and dark edges. shade: gradient within a stone.
 * glow: how much brighter the middle of a stone is. part: ready-made parts of one size that only come in the palette's colours; real is their
 * size in mm, unit the one in the building plan.
 */
export const STYLES = {
  roman: { lay: rows, size: 1, grout: '#c9bda6', vary: 14, relief: 0.22, keep: 0.75, palette: palette('f1e8d6 dccbaa c9a878 b98a54 a9683f 8f4a30 6e2f24 4a2a20 2a2422 5b5a55 8b8a82 b9b6aa 6f7a55 46543c 7d95a0 4c6474 d9a58a b8917a 8f6c58') },
  byzantine: { lay: rows, size: 0.85, loose: 0.16, grout: '#4b3c30', vary: 34, relief: 0.4, keep: 0.7, gold: true, palette: palette('f7efe0 e8c9a4 c98f68 8e4f35 e6b53a b98420 7a5212 a01f2a 6a1220 1c3f94 14245c 3f78c4 1c7f86 2f6b3f 173c2a 14131c 7f7a86 efe3a8') },
  klimt: { lay: ornaments, size: 1, grout: '#3a2a16', vary: 16, relief: 0.25, keep: 0.85, palette: palette('fbeeb4 f3d46a e0ae35 c48a1f 94611a 5e3c14 2a1b10') },
  cubist: { lay: shards, size: 2.4, grout: '#1d1a18', vary: 10, relief: 0, shade: 46, keep: 0.8, palette: palette('f0e6d2 d8c3a0 b99a70 94714a 6b4f36 43342a 1f1c1c a7a89f 74786f 4a5450 5f7f8c 35505f b5583c 7e8a5a') },
  gaudi: { lay: shatter, size: 1.5, grout: '#efe9dc', vary: 18, relief: 0.3, shade: 26, keep: 0.7, vivid: 1.7, palette: palette('ffffff f6d23c f08a24 d7352b 8e1c2e 1b4fa8 0f2a66 2c9bd6 18a08c 1f7a3f 8cc04b 1a1a22 e9b9a0 b56a3c 7a4a8c b9c4c8') },
  islamic: { lay: stars, size: 1, grout: '#f3ecdb', vary: 10, relief: 0.2, keep: 0.6, palette: palette('fbf6e8 e9d7ad d49a3a a55a24 5e2a1a 0f3f8c 0a1f52 1f8fb0 3cc0bf 0f6b5a 2d8a4e 12131a 8fa3b0') },
  pool: { lay: squares, size: 1, grout: '#f4f4f1', vary: 10, relief: 0.3, shade: 22, keep: 0.9, palette: palette('ffffff e3e6e6 b4babd 7c858a 454c52 15181c f3d9c0 dba87e a8683f 5f3520 f4d44a ee8b2d cf3030 7c1c26 f0a3b0 1f4ea3 12275c 59a9dd 1e8f98 9fd8cf 1f7a48 9cc457 6b4a94') },
  glass: { lay: shards, size: 2, grout: '#14120f', vary: 12, relief: 0, glow: 34, keep: 0.75, vivid: 1.9, palette: palette('fff6d8 ffd84a f59a1c d9481c b3121f 6a0f2a c2417a 6b2f8f 2a2f94 0f5fc0 3fa9e0 0f8f8a 1a7a3a 7fb52e 5a3a1c e8b890 c9d6dc 5f7078 1a1c28') },
  bricks: { lay: board, size: 1, part: 'stud', real: 8, unit: 8, grout: '#2a2a2c', relief: 0.25, palette: palette('f4f4f2 a3a2a4 6b6e70 1f2022 c91a09 720e0f fe8a18 f2cd37 fff03a e4cd9e aa7d55 7c503a 352100 d09168 f6d7b3 237841 184632 4b9f4a bbe90b 9b9a5a a0bcac 008f9b 36aebf 0055bf 0a3463 5a93db 9fc3e9 81007b ac78ba c870a0 fecccf 6074a1') },
  beads: { lay: board, size: 1, part: 'ring', real: 5, unit: 5, grout: '#e8e6e0', palette: palette('ffffff ece2c0 f7d53c f09a24 e0563a b8232f f0a7b6 d9568b 7a4a94 b69bd0 27418f 2f7bc4 7fc0e8 1f7a4d 6fbf73 a5d6a0 5fc7bd 5b3a29 a4683f d9a877 f3cba8 8d9092 c4c7c8 505457 16181a 7c1c2b d8c18f 8a9a4b') },
  stitch: { lay: board, size: 1, part: 'cross', real: 1.8, unit: 4, grout: '#f3eee2', palette: palette('fcfbf8 b9b9b4 8c8d8c 5a5c5e 000000 ab1f3a c72b3b e24874 f4a4ae fbd3cd 815000 a26a2f c79b67 e3cba6 f2e3ce 5e2f16 fbd7b8 efb08a c8744a e8641b ffa32b fdd755 fff3a8 1b5300 3f8f29 8cc27a c6dca4 5e6b47 0e4b5a 2f8c8d 90c9c5 14284f 2c599c 4a7ab2 6d9ac8 b8d3e8 5c2a68 95609f d3b3d6') },
};

// ---------- the picture ----------

/** Mean over a square around every field, r fields to each side. */
function blur(src, w, h, r) {
  r = Math.max(1, Math.round(r));
  const pass = (from, n, m, step, next) => { // along lines of n fields that lie step apart
    const out = new Float32Array(from.length);
    for (let l = 0; l < m; l++) {
      const at = i => l * next + Math.min(n - 1, Math.max(0, i)) * step;
      let sum = 0; for (let i = -r; i <= r; i++) sum += from[at(i)];
      for (let i = 0; i < n; i++) { out[at(i)] = sum / (2 * r + 1); sum += from[at(i + r + 1)] - from[at(i - r)]; }
    }
    return out;
  };
  return pass(pass(src, w, h, 1, w), h, w, w, 1);
}

/** What the layouts need to know: how strong the outline is at every field, and which way it runs (angle across it). */
function outlines(rgb, w, h, size) {
  let l = new Float32Array(w * h);
  for (let i = 0; i < l.length; i++) l[i] = luma(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]);
  l = blur(blur(l, w, h, size / 6), w, h, size / 6);
  const xx = new Float32Array(w * h), xy = new Float32Array(w * h), yy = new Float32Array(w * h), edge = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const p = y * w + x, gx = l[p + 1] - l[p - 1], gy = l[p + w] - l[p - w];
    edge[p] = Math.hypot(gx, gy) * size / 12;
    if (edge[p] > 2) { xx[p] = gx * gx; xy[p] = gx * gy; yy[p] = gy * gy; } // weaker ones are noise
  }
  const sum = [xx, xy, yy].map(() => new Float32Array(w * h));
  for (const [r, weight] of [[size / 3, 1], [size * 1.5, 0.3], [size * 5, 0.05], [size * 20, 0.01]]) // near outlines count most, calm parts follow distant ones
    [xx, xy, yy].forEach((m, k) => { const soft = blur(m, w, h, r); for (let i = 0; i < soft.length; i++) sum[k][i] += soft[i] * weight; });
  const angle = new Float32Array(w * h);
  for (let i = 0; i < angle.length; i++) angle[i] = Math.atan2(2 * sum[1][i], sum[0][i] - sum[2][i] - 1e-3) / 2; // undecided: level rows
  return { edge, angle };
}

/** Fields that belong to the calm background: reached from the upper edges without crossing an outline or changing colour. */
function background(rgb, edge, w, h) {
  const mask = new Uint8Array(w * h), from = new Int32Array(w * h), queue = [];
  const add = (p, seed) => { if (!mask[p]) { mask[p] = 1; from[p] = seed; queue.push(p); } };
  for (let x = 0; x < w; x += 4) add(x, x);
  for (let y = 0; y < h * 0.6; y += 4) { add(y * w, y * w); add(y * w + w - 1, y * w + w - 1); }
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i], x = p % w, s = from[p] * 3;
    if (edge[p] > 9) continue;
    for (const q of [x && p - 1, x < w - 1 && p + 1, p - w, p + w]) {
      if (q === false || q === 0 || q < 0 || q >= mask.length || mask[q]) continue;
      if (Math.abs(rgb[q * 3] - rgb[s]) + Math.abs(rgb[q * 3 + 1] - rgb[s + 1]) + Math.abs(rgb[q * 3 + 2] - rgb[s + 2]) < 110) add(q, from[p]);
    }
  }
  return blur(Float32Array.from(mask), w, h, 6).map(v => v > 0.5 ? 1 : 0); // no single stones left out
}

// ---------- polygons: flat lists x, y, x, y ----------

/** The part of a convex polygon where (x, y) * n <= d. */
function clip(poly, nx, ny, d) {
  const out = [];
  for (let i = 0; i < poly.length; i += 2) {
    const j = (i + 2) % poly.length, a = poly[i] * nx + poly[i + 1] * ny - d, b = poly[j] * nx + poly[j + 1] * ny - d;
    if (a <= 0) out.push(poly[i], poly[i + 1]);
    if (a < 0 !== b < 0 && a !== b) { const t = a / (a - b); if (t > 0 && t < 1) out.push(poly[i] + t * (poly[j] - poly[i]), poly[i + 1] + t * (poly[j + 1] - poly[i + 1])); }
  }
  return out;
}

export function area(poly) { // positive when clockwise on the screen
  let sum = 0;
  for (let i = 0; i < poly.length; i += 2) { const j = (i + 2) % poly.length; sum += poly[i] * poly[j + 1] - poly[j] * poly[i + 1]; }
  return sum / 2;
}

function middle(poly) {
  let x = 0, y = 0; for (let i = 0; i < poly.length; i += 2) { x += poly[i]; y += poly[i + 1]; }
  return [x * 2 / poly.length, y * 2 / poly.length];
}

/** Every edge of a convex polygon moved inwards by d. */
function inset(poly, d) {
  let out = poly; const turn = Math.sign(area(poly));
  for (let i = 0; i < poly.length && out.length > 4; i += 2) {
    const j = (i + 2) % poly.length, dx = poly[j] - poly[i], dy = poly[j + 1] - poly[i + 1], l = Math.hypot(dx, dy);
    if (l < 1e-6) continue;
    const nx = dy / l * turn, ny = -dx / l * turn;
    out = clip(out, nx, ny, poly[i] * nx + poly[i + 1] * ny - d);
  }
  return out;
}

const box = (x, y, rx, ry, angle = 0) => {
  const c = Math.cos(angle), s = Math.sin(angle);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([u, v]) => [x + u * rx * c - v * ry * s, y + u * rx * s + v * ry * c]);
};
const cutLine = (poly, x, y, angle) => { const nx = Math.cos(angle), ny = Math.sin(angle), d = x * nx + y * ny; return [clip(poly, nx, ny, d), clip(poly, -nx, -ny, -d)]; };

// ---------- layouts: each returns polygons without joints, or with their own where it says so ----------

/** Stones found by place: cells of about the largest stone's size. */
class Near {
  constructor(w, h, cell) { this.cell = cell; this.cols = Math.ceil(w / cell) + 2; this.map = Array.from({ length: this.cols * (Math.ceil(h / cell) + 2) }, () => []); this.rows = this.map.length / this.cols; }
  add(s) { this.map[(Math.floor(s.y / this.cell) + 1) * this.cols + Math.floor(s.x / this.cell) + 1].push(s); }
  *around(x, y) {
    const cx = Math.floor(x / this.cell) + 1, cy = Math.floor(y / this.cell) + 1;
    for (let j = Math.max(0, cy - 1); j <= Math.min(this.rows - 1, cy + 1); j++) for (let i = Math.max(0, cx - 1); i <= Math.min(this.cols - 1, cx + 1); i++) yield* this.map[j * this.cols + i];
  }
}

const quarter = Math.PI / 2;
/** Angle between two stones' rows. Rows look the same after a quarter turn. */
const between = (a, b) => { const d = b - a - quarter * Math.round((b - a) / quarter); return a + d / 2; };

/** Rows of squarish stones along the outlines, like Roman and Byzantine masters laid them. */
function rows({ w, h, sizeAt, size, edge, angle, rand, joint, style }) {
  const near = new Near(w, h, size), all = [];
  const tryAt = (x, y, tight) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const p = Math.floor(y) * w + Math.floor(x), a = angle[p], s = sizeAt(p), c = Math.cos(a), n = Math.sin(a);
    for (const o of near.around(x, y)) {
      const dx = o.x - x, dy = o.y - y;
      if (Math.max(Math.abs(dx * c + dy * n), Math.abs(dy * c - dx * n)) < tight * (s + o.s) / 2) return;
    }
    const stone = { x, y, a, s }; near.add(stone); all.push(stone);
  };
  // the first rows lie on both sides of the strongest outlines, all others grow from them
  const seeds = []; for (let p = 0; p < edge.length; p++) if (edge[p] > 7) seeds.push(p);
  seeds.sort((a, b) => edge[b] - edge[a]);
  for (const p of seeds) {
    const x = p % w + 0.5, y = Math.floor(p / w) + 0.5, s = sizeAt(p) / 2, dx = Math.cos(angle[p]) * s, dy = Math.sin(angle[p]) * s;
    tryAt(x + dx, y + dy, 0.9); tryAt(x - dx, y - dy, 0.9);
  }
  if (!all.length) tryAt(w / 2, h / 2, 0.9);
  const loose = style.loose ?? 0.06;
  for (let i = 0; i < all.length; i++) {
    const { x, y, a, s } = all[i], c = Math.cos(a) * s, n = Math.sin(a) * s;
    for (const [dx, dy] of [[-n, c], [n, -c], [c, n], [-c, -n]]) tryAt(x + dx, y + dy, 0.86);
  }
  for (let y = 0; y < h; y += size / 6) for (let x = 0; x < w; x += size / 6) tryAt(x, y, 0.68); // small stones close the gaps
  for (const s of all) { s.a += (rand() - 0.5) * loose; }
  return all.map(s => {
    let poly = box(s.x, s.y, s.s * 0.62, s.s * 0.62, s.a);
    for (const o of near.around(s.x, s.y)) {
      if (o === s) continue;
      const dx = o.x - s.x, dy = o.y - s.y, a = between(s.a, o.a), to = Math.atan2(dy, dx), n = a + quarter * Math.round((to - a) / quarter);
      const nx = Math.cos(n), ny = Math.sin(n);
      poly = clip(poly, nx, ny, s.x * nx + s.y * ny + (dx * nx + dy * ny) * s.s / (s.s + o.s) - joint * Math.min(s.s, o.s) / 2);
      if (!poly.length) break;
    }
    return poly;
  });
}

/** Trencadis: broken glazed tiles of any shape. */
function shatter({ w, h, sizeAt, size, rand }) {
  const near = new Near(w, h, size * 1.5), all = [], spots = [];
  for (let y = 0; y < h; y += size / 5) for (let x = 0; x < w; x += size / 5) spots.push([x + rand() * size / 5, y + rand() * size / 5]);
  for (let i = spots.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [spots[i], spots[j]] = [spots[j], spots[i]]; }
  next: for (const [x, y] of spots) {
    if (x >= w || y >= h) continue;
    const s = sizeAt(Math.floor(y) * w + Math.floor(x)) * (0.55 + 0.9 * rand() ** 2);
    for (const o of near.around(x, y)) if (Math.hypot(o.x - x, o.y - y) < 0.8 * (s + o.s) / 2) continue next;
    const stone = { x, y, s }; near.add(stone); all.push(stone);
  }
  return all.flatMap(s => {
    let poly = box(s.x, s.y, size * 1.5, size * 1.5);
    for (const o of near.around(s.x, s.y)) {
      if (o === s) continue;
      const dx = o.x - s.x, dy = o.y - s.y, d = Math.hypot(dx, dy), nx = dx / d, ny = dy / d;
      poly = clip(poly, nx, ny, s.x * nx + s.y * ny + d / 2);
    }
    return rand() < 0.65 ? cutLine(poly, ...middle(poly), rand() * Math.PI) : [poly]; // some broke once more
  });
}

/** Cubist planes: the sheet is cut again and again, along outlines where there are any. */
function shards({ w, h, sizeAt, edge, angle, rand }) {
  const out = [], todo = [[0, 0, w, 0, w, h, 0, h]];
  while (todo.length) {
    const poly = todo.pop(), size = Math.abs(area(poly)), [mx, my] = middle(poly), s = sizeAt(Math.min(h - 1, Math.floor(my)) * w + Math.min(w - 1, Math.floor(mx)));
    if (size < s * s * (0.6 + 1.1 * rand())) { out.push(poly); continue; }
    let best = 5, line = null, long = 0, across = 0;
    for (let i = 0; i < 40; i++) { // points anywhere in the polygon: between the middle and its rim
      const k = 2 * Math.floor(rand() * poly.length / 2), l = (k + 2) % poly.length, u = rand(), v = 0.8 * Math.sqrt(rand());
      const x = mx + v * (poly[k] + u * (poly[l] - poly[k]) - mx), y = my + v * (poly[k + 1] + u * (poly[l + 1] - poly[k + 1]) - my), p = Math.min(h - 1, Math.floor(y)) * w + Math.min(w - 1, Math.floor(x));
      if (edge[p] > best) { best = edge[p]; line = [x, y, angle[p] + (rand() - 0.5) * 0.25]; }
    }
    for (let i = 0; i < poly.length; i += 2) { const d = Math.hypot(poly[i] - mx, poly[i + 1] - my); if (d > long) { long = d; across = Math.atan2(poly[i + 1] - my, poly[i] - mx); } }
    let parts = line && cutLine(poly, ...line);
    if (!parts || Math.min(...parts.map(q => Math.abs(area(q)))) < size * 0.18) parts = cutLine(poly, mx, my, across + (rand() - 0.5) * 0.9); // no slivers
    todo.push(...parts.filter(q => q.length > 4));
  }
  return out;
}

/** Cells of a square grid, split in halves or quarters where the areas want it: calls emit(x, y, edge, level). */
function cells({ w, h, size, div, weightAt }, emit) {
  const cols = Math.max(1, Math.round(w / size)), e = w / cols, n = Math.ceil(h / e - 1e-6), top = (h - n * e) / 2;
  const level = (x, y) => { // how often the coarse cell at this point is split
    const cx = (Math.floor(x / e) + 0.5) * e, cy = top + (Math.floor((y - top) / e) + 0.5) * e, v = weightAt(cx, cy);
    return v > 0.75 ? div : v > 0.2 ? Math.min(2, div) : 1;
  };
  for (let j = 0; j < n; j++) for (let i = 0; i < cols; i++) {
    const k = level((i + 0.5) * e, top + (j + 0.5) * e), s = e / k;
    for (let v = 0; v < k; v++) for (let u = 0; u < k; u++) emit(i * e + u * s, top + j * e + v * s, s, k, level);
  }
}

function squares(p) {
  const out = []; cells(p, (x, y, s) => out.push([x, y, x + s, y, x + s, y + s, x, y + s]));
  return out;
}

/** Whole equal cells only, however the sheet is cut: ready-made parts can't be split. */
function board({ w, h, size }) {
  const cols = Math.max(1, Math.round(w / size)), rows = Math.max(1, Math.round(h * cols / w)), out = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const [l, t, r, b] = [i * w / cols, j * h / rows, (i + 1) * w / cols, (j + 1) * h / rows]; out.push([l, t, r, t, r, b, l, b]); }
  return Object.assign(out, { cols, rows });
}

/** Eight-pointed stars and the crosses between them, both of several stones, as on the walls of the Alhambra and Samarkand. */
function stars(p) {
  const out = [], parts = [], { w, h } = p, lay = (part, ...polys) => polys.forEach(q => { out.push(q); parts.push(part); });
  cells({ ...p, size: p.size * 4 }, (x, y, s, k, level) => {
    const cx = x + s / 2, cy = y + s / 2, at = (r, eighths, ox = cx, oy = cy) => [ox + r * Math.cos(eighths * Math.PI / 4), oy + r * Math.sin(eighths * Math.PI / 4)];
    const R = s / 2, r = R * Math.cos(Math.PI / 4) / Math.cos(Math.PI / 8), core = R * 0.45;
    lay(0, [0, 1, 2, 3, 4, 5, 6, 7].flatMap(i => at(core, i + 0.5)));
    for (let i = 0; i < 8; i++) lay(1, [...at(r, i - 0.5), ...at(R, i), ...at(r, i + 0.5), ...at(core, i + 0.5), ...at(core, i - 0.5)]);
    for (let q = 0; q < 4; q++) { // the quarter of a cross in every corner, joined with its neighbours' where these are as large
      const [ux, uy] = [[1, 1], [-1, 1], [-1, -1], [1, -1]][q], kx = cx + ux * R, ky = cy + uy * R, e = 2 * q + 1, tip = at(R, e), whole = kx > 0 && ky > 0 && kx < w && ky < h && [[1, 1], [1, -1], [-1, 1], [-1, -1]].every(([a, b]) => level(kx + a, ky + b) === k);
      if (!whole) { lay(3, [...tip, ...at(r, e - 0.5), ...at(R, e - 1), kx, ky], [...tip, kx, ky, ...at(R, e + 1), ...at(r, e + 0.5)]); continue; }
      if (q) continue; // the star to the upper left lays all of it
      const star = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => [cx + a * s, cy + b * s]), tips = star.map((c, i) => at(R, 1 + 2 * i, ...c));
      lay(2, tips.flat());
      star.forEach((c, i) => { const d = star[(i + 1) % 4], f = 1 + 2 * i; lay(3, [...tips[i], ...at(r, f - 0.5, ...c), ...at(R, f - 1, ...c), ...at(r, f + 2.5, ...d), ...tips[(i + 1) % 4]]); });
    }
  });
  return Object.assign(out, { parts });
}
const PARTS = palette('e0a93c 14479c fbf6e8 1f9fae'); // star, its points, cross, its arms

const MARKS = ['', 'spiral', 'eye', 'triangles', 'frames', 'checks'];

/** Golden rectangles of many sizes with ornaments on calm ground, small plain squares where there is detail. */
function ornaments(p) {
  const { w, h, edge, rand, weightAt } = p, out = [], marks = [];
  const cols = Math.max(1, Math.round(w / p.size)), e = w / cols, n = Math.ceil(h / e - 1e-6), top = (h - n * e) / 2, used = new Uint8Array(cols * n), detail = new Float32Array(cols * n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) detail[Math.min(n - 1, Math.floor((y - top) / e)) * cols + Math.min(cols - 1, Math.floor(x / e))] += edge[y * w + x] / (e * e);
  const calm = (i, j) => weightAt((i + 0.5) * e, top + (j + 0.5) * e) < 0.2 ? detail[j * cols + i] : Infinity;
  const fits = (i, j, a, b) => { if (i + a > cols || j + b > n) return false; let sum = 0; for (let v = j; v < j + b; v++) for (let u = i; u < i + a; u++) { if (used[v * cols + u]) return false; sum += calm(u, v); } return sum / (a * b) < 4 + 6 / Math.max(a, b); };
  const put = (i, j, a, b, mark) => { for (let v = j; v < j + b; v++) used.fill(1, v * cols + i, v * cols + i + a); const x = i * e, y = top + j * e; out.push([x, y, x + a * e, y, x + a * e, y + b * e, x, y + b * e]); marks.push(mark); };
  for (const [a, b, chance] of [[5, 5, 0.03], [4, 4, 0.05], [3, 3, 0.09], [2, 4, 0.05], [2, 2, 0.12], [1, 3, 0.12], [3, 1, 0.08], [1, 2, 0.25], [2, 1, 0.15]])
    for (let j = 0; j < n; j++) for (let i = 0; i < cols; i++)
      if (rand() < chance && fits(i, j, a, b)) put(i, j, a, b, a > 1 && b > 1 ? a === b ? 1 + Math.floor(rand() * 5) : 3 + Math.floor(rand() * 3) : 0);
  for (let j = 0; j < n; j++) for (let i = 0; i < cols; i++) {
    if (used[j * cols + i]) continue;
    const v = weightAt((i + 0.5) * e, top + (j + 0.5) * e), k = v > 0.75 ? p.div : v > 0.2 ? Math.min(2, p.div) : 1, s = e / k;
    for (let b = 0; b < k; b++) for (let a = 0; a < k; a++) { const x = i * e + a * s, y = top + j * e + b * s; out.push([x, y, x + s, y, x + s, y + s, x, y + s]); marks.push(0); }
  }
  return Object.assign(out, { marks });
}

// ---------- colours ----------

/** Mean colour of the picture below a convex polygon. */
function meanBelow(rgb, w, h, poly) {
  let x0 = w, y0 = h, x1 = 0, y1 = 0; const sum = [0, 0, 0]; let n = 0;
  for (let i = 0; i < poly.length; i += 2) { x0 = Math.min(x0, poly[i]); x1 = Math.max(x1, poly[i]); y0 = Math.min(y0, poly[i + 1]); y1 = Math.max(y1, poly[i + 1]); }
  const take = (x, y) => { const p = (Math.min(h - 1, Math.max(0, Math.floor(y))) * w + Math.min(w - 1, Math.max(0, Math.floor(x)))) * 3; for (let c = 0; c < 3; c++) sum[c] += rgb[p + c]; n++; };
  const step = Math.max(1, Math.max(x1 - x0, y1 - y0) / 12), turn = Math.sign(area(poly));
  for (let y = Math.max(0, y0) + step / 2; y < Math.min(h, y1); y += step) for (let x = Math.max(0, x0) + step / 2; x < Math.min(w, x1); x += step) {
    let inside = true;
    for (let i = 0; i < poly.length && inside; i += 2) { const j = (i + 2) % poly.length; inside = ((poly[j] - poly[i]) * (y - poly[i + 1]) - (poly[j + 1] - poly[i + 1]) * (x - poly[i])) * turn >= 0; }
    if (inside) take(x, y);
  }
  if (!n) take(...middle(poly));
  return sum.map(v => v / n);
}

/** The palette's closest colour, moved towards the brightness of c by keep. */
function fromPalette(c, colours, keep) {
  const y = luma(...c); let best = null, bestD = Infinity;
  for (const p of colours) {
    const dy = luma(...p) - y, d = 0.6 * dy * dy + c.reduce((s, v, k) => s + (p[k] - v - dy) ** 2, 0); // the hue counts more than the brightness
    if (d < bestD) { bestD = d; best = p; }
  }
  const by = luma(...best), to = by + keep * (y - by);
  return to < by ? best.map(v => v * to / by) : best.map(v => 255 - (255 - v) * (255 - to) / (255 - by || 1));
}
/** The colour of the list that looks closest. */
export function nearest([r, g, b], colours) {
  let best = 0, bestD = Infinity;
  colours.forEach((p, i) => {
    const m = (r + p[0]) / 512, d = (2 + m) * (r - p[0]) ** 2 + 4 * (g - p[1]) ** 2 + (3 - m) * (b - p[2]) ** 2; // the eye weighs the channels differently
    if (d < bestD) { bestD = d; best = i; }
  });
  return best;
}
const GOLD = STYLES.klimt.palette;
/** All colours to buy for a style. */
export const coloursOf = name => name === 'klimt' ? [...GOLD, ...STYLES.byzantine.palette] : STYLES[name].gold ? [...STYLES[name].palette, ...GOLD] : STYLES[name].palette;
/** Gold of about brightness y. */
function goldOf(y) {
  let i = 0; while (i < GOLD.length - 2 && luma(...GOLD[i + 1]) > y) i++;
  const a = luma(...GOLD[i]), b = luma(...GOLD[i + 1]), t = Math.min(1, Math.max(0, (a - y) / (a - b)));
  return GOLD[i].map((v, k) => v + t * (GOLD[i + 1][k] - v));
}

// ---------- both together ----------

/**
 * Lay the picture rgb (RGB means, w x h) in stones. count: stones along the width. div: how much smaller stones get in the areas
 * (fractions of the sheet). joint: width of the joints in relation to a stone, 0..1. plain: the picture has only these colours, as a word
 * on its ground, the ground first, so no stone mixes them. bare marks the stones of that ground.
 * Returns flat arrays for the painter: corners of stone i lie in points from start[i] to start[i + 1], own is its colour in the picture, dyed in the style.
 */
export function layStones({ rgb, w, h, style: name, count, joint = 0.12, areas = [], div = 1, seed = 1, plain = null }) {
  const style = STYLES[name], rand = rng(seed * 7919 + 1), size = w / count * style.size, weights = areas.length ? areaWeights(areas, w, h) : null;
  const weightAt = (x, y) => weights ? weights[Math.min(h - 1, Math.max(0, Math.floor(y))) * w + Math.min(w - 1, Math.max(0, Math.floor(x)))] : 0;
  const sizeAt = p => weights ? size * div ** -weights[p] : size;
  const { edge, angle } = outlines(rgb, w, h, w / count), ground = style.gold && !plain ? background(rgb, edge, w, h) : null;
  const polys = style.lay({ w, h, size, sizeAt, weightAt, div, edge, angle, rand, joint, style });
  const points = [], start = [0], own = [], dyed = [], shade = [], marks = [], bare = [];
  polys.forEach((raw, i) => {
    if (raw.length < 6) return;
    const full = Math.sqrt(Math.abs(area(raw))), poly = style.lay === rows || style.part ? raw : inset(raw, joint * Math.min(full, size) / 2);
    if (poly.length < 6 || Math.abs(area(poly)) < full * full * 0.05 || full < size / div * 0.18) return;
    const [x, y] = middle(poly); if (poly.every((v, k) => k % 2 || v <= 0 || v >= w) || poly.every((v, k) => k % 2 === 0 || v <= 0 || v >= h)) return;
    let c = meanBelow(rgb, w, h, poly); if (plain) { const k = nearest(c, plain); c = plain[k]; bare.push(k ? 0 : 1); }
    if (style.part) c = style.palette[nearest(c, style.palette)];
    const light = luma(...c), calm = weightAt(x, y);
    let d;
    if (style.part) d = c;
    else if (name === 'klimt') { // people keep their colours, all around turns to gold with a few glass stones
      const vivid = Math.max(...c) - Math.min(...c), glass = rand() < 0.05 && !calm, gold = goldOf(35 + light * 0.87);
      d = glass ? fromPalette(c, STYLES.byzantine.palette, 0.8) : gold.map((v, k) => { const g = v + Math.min(0.45, Math.max(0, vivid - 60) / 200) * (c[k] - v); return g + calm * 0.7 * (c[k] - g); });
    } else if (ground?.[Math.min(h - 1, Math.max(0, Math.floor(y))) * w + Math.min(w - 1, Math.max(0, Math.floor(x)))]) d = goldOf(105 + light * 0.5);
    else d = fromPalette(style.vivid ? c.map(v => Math.min(255, Math.max(0, light + style.vivid * (v - light)))) : c, style.palette, style.keep + (1 - style.keep) * calm * 0.6);
    if (polys.parts) { const p = fromPalette(c, [PARTS[polys.parts[i]]], 0.65); d = d.map((v, k) => v + 0.6 * (1 - calm) * (p[k] - v)); } // or the pattern would drown in the picture
    const vary = (rand() + rand() - 1) * (style.vary ?? 0) * (1 - 0.6 * calm);
    for (let k = 0; k < 3; k++) { own.push(Math.round(c[k] + vary)); dyed.push(Math.round(d[k] + vary)); }
    shade.push(style.shade ? (rand() - 0.5) * 2 * style.shade * (1 - 0.6 * calm) : 0); marks.push(polys.marks?.[i] ?? 0);
    points.push(...poly); start.push(points.length);
  });
  return { style: name, w, h, size, cols: polys.cols, rows: polys.rows, points: Float32Array.from(points), start: Uint32Array.from(start), own: Uint8ClampedArray.from(own), dyed: Uint8ClampedArray.from(dyed), shade: Float32Array.from(shade), marks: Uint8Array.from(marks), bare: Uint8Array.from(bare) };
}

// ---------- painting ----------

function drawMark(ctx, kind, x, y, r, dark, light, turn) {
  ctx.lineWidth = r * 0.17; ctx.strokeStyle = dark; ctx.fillStyle = dark; ctx.beginPath();
  if (kind === 'spiral') {
    for (let i = 0; i <= 60; i++) { const a = turn * i / 60 * Math.PI * 5, d = r * 0.86 * i / 60; ctx.lineTo(x + d * Math.cos(a), y + d * Math.sin(a)); }
    ctx.stroke();
  } else if (kind === 'eye') {
    ctx.moveTo(x - r * 0.88, y); ctx.quadraticCurveTo(x, y - r * 0.95, x + r * 0.88, y); ctx.quadraticCurveTo(x, y + r * 0.95, x - r * 0.88, y); ctx.fillStyle = light; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, r * 0.3, 0, 7); ctx.fillStyle = dark; ctx.fill();
  } else if (kind === 'triangles') {
    for (const k of [-1, 0, 1]) { const t = y + k * r * 0.58; ctx.moveTo(x - r * 0.7, t + r * 0.25); ctx.lineTo(x, t - r * 0.27); ctx.lineTo(x + r * 0.7, t + r * 0.25); ctx.closePath(); }
    ctx.fill();
  } else if (kind === 'frames') { for (const k of [0.75, 0.38]) ctx.rect(x - r * k, y - r * k, 2 * r * k, 2 * r * k); ctx.stroke(); }
  else { const s = r * 0.4; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if ((i + j) % 2) ctx.rect(x + (i - 2) * s, y + (j - 2) * s, s, s); ctx.fill(); }
}

/** A ready-made part around x, y in the colours css(change in brightness) gives. */
function drawPart(ctx, kind, x, y, r, css, ground) {
  const disc = (dx, dy, k, color) => { ctx.beginPath(); ctx.arc(x + dx * r, y + dy * r, k * r, 0, 7); ctx.fillStyle = color; ctx.fill(); };
  if (kind === 'stud') { disc(0.08, 0.1, 0.62, css(-38)); disc(0, 0, 0.6, css(14)); }
  else if (kind === 'ring') { disc(0, 0, 0.97, css(-22)); disc(-0.05, -0.05, 0.88, css(8)); disc(0, 0, 0.4, css(-55)); disc(0.03, 0.03, 0.33, ground); }
  else {
    ctx.lineCap = 'round'; ctx.lineWidth = r * 0.5;
    for (const [k, by] of [[-1, -20], [1, 10]]) { ctx.beginPath(); ctx.moveTo(x - 0.68 * r * k, y + 0.68 * r); ctx.lineTo(x + 0.68 * r * k, y - 0.68 * r); ctx.strokeStyle = css(by); ctx.stroke(); }
  }
}

/** Draw stones on the whole canvas. dye: 0 the picture's colours to 1 the style's. view: the canvas shows the part of a W x H sheet that starts at x, y. clear: leave out the ground of a word. */
export function paintStones(ctx, m, dye, { W, H, x: left, y: top } = { W: ctx.canvas.width, H: ctx.canvas.height, x: 0, y: 0 }, clear = false) {
  const style = STYLES[m.style], { points: p, start } = m, n = start.length - 1, line = m.size * 0.07;
  const lit = new Path2D(), dim = new Path2D(), css = (c, by = 0) => `rgb(${c.map(v => Math.round(Math.min(255, Math.max(0, v + by))))})`;
  ctx.save(); ctx.setTransform(W / m.w, 0, 0, H / m.h, -left, -top);
  ctx.fillStyle = style.grout;
  if (!clear) ctx.fillRect(0, 0, m.w, m.h);
  else { // joints only between and around the stones that stay
    const bed = new Path2D();
    for (let i = 0; i < n; i++) if (!m.bare[i]) { for (let k = start[i]; k < start[i + 1]; k += 2) bed[k > start[i] ? 'lineTo' : 'moveTo'](p[k], p[k + 1]); bed.closePath(); }
    ctx.strokeStyle = style.grout; ctx.lineWidth = m.size * 0.3; ctx.lineJoin = 'round'; for (const how of ['fill', 'stroke']) ctx[how](bed);
  }
  for (let i = 0; i < n; i++) {
    if (clear && m.bare[i]) continue;
    const a = start[i], b = start[i + 1], c = [0, 1, 2].map(k => m.own[i * 3 + k] + dye * (m.dyed[i * 3 + k] - m.own[i * 3 + k]));
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, turn = 0;
    ctx.beginPath();
    for (let k = a; k < b; k += 2) {
      const x = p[k], y = p[k + 1], j = k + 2 < b ? k + 2 : a; ctx.lineTo(x, y); turn += x * p[j + 1] - p[j] * y;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    ctx.closePath();
    if (m.shade[i]) {
      const g = m.shade[i] > 0 ? ctx.createLinearGradient(x0, y0, x1, y1) : ctx.createLinearGradient(x1, y0, x0, y1), s = Math.abs(m.shade[i]) / 2;
      g.addColorStop(0, css(c, s)); g.addColorStop(1, css(c, -s)); ctx.fillStyle = g;
    } else if (style.glow) { // light comes through from behind
      const x = (x0 + x1) / 2, y = (y0 + y1) / 2, g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(x1 - x0, y1 - y0) * 0.6);
      g.addColorStop(0, css(c, style.glow)); g.addColorStop(1, css(c, -style.glow)); ctx.fillStyle = g;
    } else ctx.fillStyle = css(c);
    if (!style.part || style.part === 'stud') ctx.fill();
    if (style.part) drawPart(ctx, style.part, (x0 + x1) / 2, (y0 + y1) / 2, Math.min(x1 - x0, y1 - y0) / 2, by => css(c, by), style.grout);
    if (m.marks[i]) drawMark(ctx, MARKS[m.marks[i]], (x0 + x1) / 2, (y0 + y1) / 2, Math.min(x1 - x0, y1 - y0) / 2, css(c, -75), css(c, 60), i % 2 ? 1 : -1);
    if (style.relief) for (let k = a; k < b; k += 2) { // light falls in from the upper left
      const j = k + 2 < b ? k + 2 : a, dx = p[j] - p[k], dy = p[j + 1] - p[k + 1], l = Math.hypot(dx, dy) || 1, nx = dy / l * Math.sign(turn), ny = -dx / l * Math.sign(turn), side = nx * 0.6 + ny * 0.8, path = side < -0.2 ? lit : side > 0.2 ? dim : null;
      if (path) { path.moveTo(p[k] - nx * line / 2, p[k + 1] - ny * line / 2); path.lineTo(p[j] - nx * line / 2, p[j + 1] - ny * line / 2); }
    }
  }
  ctx.lineWidth = line;
  if (style.relief) { ctx.strokeStyle = `rgb(255 255 255 / ${style.relief})`; ctx.stroke(lit); ctx.strokeStyle = `rgb(0 0 0 / ${style.relief})`; ctx.stroke(dim); }
  ctx.restore();
}
