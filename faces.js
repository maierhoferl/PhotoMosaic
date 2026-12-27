// Finds faces with YuNet, a small neural network (yunet/), in plain JavaScript: the page allows neither fetch nor WebAssembly.
// The weights are only loaded with the first photo. Grids are { w, h, n, v }: n values per field, field by field.

let net = null;

const load = async () => {
  const { default: text } = await import('./yunet/weights.mjs'), all = new Float32Array(Uint8Array.from(atob(text), c => c.charCodeAt(0)).buffer);
  let at = 0;
  const take = n => all.subarray(at, at += n);
  const layer = (from, to) => ({ mix: take(from * to), add: take(to), blur: take(to * 9), bias: take(to) }); // one value per pair of channels, then 3 x 3 within each channel
  const first = { blur: take(16 * 3 * 9), bias: take(16) };
  const body = [[16, 16], [16, 16], [16, 32], [32, 32], [32, 64], ...Array(9).fill([64, 64])].map(p => layer(...p));
  const heads = [1, 4, 1].map(to => [0, 1, 2].map(() => layer(64, to)));
  return { first, body, heads };
};

/** 3 x 3 filter over the picture, every second pixel. */
function start(data, w, h, W, H, { blur, bias }) {
  const n = 16, out = { w: W / 2, h: H / 2, n, v: new Float32Array(W * H / 4 * n) };
  for (let y = 0, o = 0; y < H; y += 2) for (let x = 0; x < W; x += 2, o += n) for (let k = 0; k < n; k++) {
    let sum = bias[k];
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
      const a = x + i - 1, b = y + j - 1; if (a < 0 || b < 0 || a >= w || b >= h) continue;
      const p = (b * w + a) * 4, f = k * 27 + j * 3 + i;
      sum += blur[f] * data[p + 2] + blur[f + 9] * data[p + 1] + blur[f + 18] * data[p]; // trained on blue, green, red
    }
    out.v[o + k] = Math.max(0, sum);
  }
  return out;
}

function run({ w, h, n, v }, { mix, add, blur, bias }, floor = 0) {
  const to = add.length, mid = new Float32Array(w * h * to), out = new Float32Array(w * h * to);
  const by = new Float32Array(n * to); for (let k = 0; k < to; k++) for (let c = 0; c < n; c++) by[c * to + k] = mix[k * n + c];
  for (let p = 0; p < w * h; p++) {
    const o = p * to; for (let k = 0; k < to; k++) mid[o + k] = add[k];
    for (let c = 0; c < n; c++) { const s = v[p * n + c]; if (s) for (let k = 0, b = c * to; k < to; k++) mid[o + k] += s * by[b + k]; } // many are 0
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * to; for (let k = 0; k < to; k++) out[o + k] = bias[k];
    for (let j = Math.max(0, 1 - y); j < Math.min(3, h - y + 1); j++) for (let i = Math.max(0, 1 - x); i < Math.min(3, w - x + 1); i++) {
      const a = ((y + j - 1) * w + x + i - 1) * to, f = j * 3 + i;
      for (let k = 0; k < to; k++) out[o + k] += mid[a + k] * blur[k * 9 + f];
    }
    for (let k = 0; k < to; k++) if (out[o + k] < floor) out[o + k] = floor;
  }
  return { w, h, n: to, v: out };
}

function halve({ w, h, n, v }) {
  const out = { w: w / 2, h: h / 2, n, v: new Float32Array(w * h / 4 * n) };
  for (let y = 0, o = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) for (let k = 0; k < n; k++, o++) {
    const p = (y * w + x) * n + k; out.v[o] = Math.max(v[p], v[p + n], v[p + w * n], v[p + w * n + n]);
  }
  return out;
}

/** The fine grid plus the coarse one at twice its size. */
const join = (fine, coarse) => ({ ...fine, v: fine.v.map((s, i) => {
  const p = Math.floor(i / fine.n), x = p % fine.w >> 1, y = Math.floor(p / fine.w) >> 1;
  return s + coarse.v[(y * coarse.w + x) * fine.n + i % fine.n];
}) });

/** What the network says about RGBA pixels: [kind, box, face] on fields of 8, 16 and 32 pixels, before any scaling to 0..1. */
export async function look(data, w, h) {
  const { first, body: b, heads } = await (net ??= load().catch(e => { net = null; throw e; })), up = v => Math.ceil(v / 32) * 32;
  const chain = (g, ...layers) => layers.reduce((g, l) => run(g, l), g);
  const c8 = chain(halve(chain(halve(chain(start(data, w, h, up(w), up(h), first), b[0])), b[1], b[2], b[3], b[4])), b[5], b[6]);
  const c16 = chain(halve(c8), b[7], b[8]), c32 = chain(halve(c16), b[9], b[10]);
  const p32 = run(c32, b[11]), p16 = run(join(c16, p32), b[12]), p8 = run(join(c8, p16), b[13]);
  return heads.map(three => [p8, p16, p32].map((p, i) => run(p, three[i], -Infinity)));
}

const SURE = 0.6; // 0 to 1

/** Faces in RGBA pixels (best about 256 along the long side) with hair and chin as [left, top, right, bottom] in fractions, largest first. */
export async function findFaces(data, w, h) {
  const [kind, box, face] = await look(data, w, h), part = v => 1 / (1 + Math.exp(-v)), hits = [], found = [];
  kind.forEach((g, i) => g.v.forEach((v, p) => {
    const score = Math.sqrt(part(v) * part(face[i].v[p])); if (score < SURE) return;
    const step = 8 << i, [dx, dy, dw, dh] = box[i].v.subarray(p * 4, p * 4 + 4);
    hits.push({ score, x: (p % g.w + dx) * step, y: (Math.floor(p / g.w) + dy) * step, w: Math.exp(dw) * step, h: Math.exp(dh) * step }); // x, y: centre
  }));
  const shared = (a, b) => {
    const over = k => Math.max(0, Math.min(a[k[0]] + a[k[1]] / 2, b[k[0]] + b[k[1]] / 2) - Math.max(a[k[0]] - a[k[1]] / 2, b[k[0]] - b[k[1]] / 2)), s = over('xw') * over('yh');
    return s / (a.w * a.h + b.w * b.h - s);
  };
  for (const f of hits.sort((a, b) => b.score - a.score)) if (found.every(o => shared(f, o) < 0.3)) found.push(f);
  const cut = v => Math.min(1, Math.max(0, v));
  return found.sort((a, b) => b.w * b.h - a.w * a.h).map(f => [cut((f.x - 0.6 * f.w) / w), cut((f.y - 0.75 * f.h) / h), cut((f.x + 0.6 * f.w) / w), cut((f.y + 0.6 * f.h) / h)]);
}
