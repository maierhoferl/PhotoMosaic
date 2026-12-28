// Whole photos turned and shifted so they fit into a word or shape: no grid, each lies along the closest edge.

const SIDE = 6;         // sample points along each side of a photo
const LEVELS = 256;     // of the score below, one list of places each

/** Mean over a square of 2 r + 1 fields, twice, so it fades out softly. */
function blur(v, w, h, r) {
  for (let pass = 0; pass < 2; pass++) for (const [n, m, step, line] of [[w, h, 1, w], [h, w, w, 1]]) {
    const out = new Float32Array(v.length);
    for (let j = 0; j < m; j++) {
      let sum = 0; for (let i = 0; i < Math.min(r, n); i++) sum += v[j * line + i * step];
      for (let i = 0; i < n; i++) {
        if (i + r < n) sum += v[j * line + (i + r) * step];
        if (i - r > 0) sum -= v[j * line + (i - r - 1) * step];
        out[j * line + i * step] = sum / (2 * r + 1);
      }
    }
    v = out;
  }
  return v;
}

/** Direction of the edges around every pixel, -45 to 45 degrees in radians: a quarter turn fits just as well, and people stay upright. */
function directions(ink, w, h, size) {
  const soft = blur(ink, w, h, 1), c = new Float32Array(w * h), s = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, dx = soft[i + 1] - soft[i - 1], dy = soft[i + w] - soft[i - w], g = dx * dx + dy * dy;
    if (g > 1e-6) { const a = 4 * Math.atan2(dy, dx); c[i] = g * Math.cos(a); s[i] = g * Math.sin(a); }
  }
  const reach = [0.4, 1.5, 5].map(k => { const r = Math.max(1, Math.round(size * k)); return [blur(c, w, h, r), blur(s, w, h, r)]; }); // far from any edge the wider ones decide
  return Float32Array.from(ink, (_, i) => { let u = 0, v = 0; reach.forEach(([a, b], k) => { u += a[i] / 20 ** k; v += b[i] / 20 ** k; }); return u || v ? Math.atan2(v, u) / 4 : 0; });
}

/**
 * Places photos of tw x th pixels on the ink (0..1 per pixel, w x h) as [centre x, centre y, angle]. The best place comes first: on much bare
 * ink, little beyond the edge, little on other photos, and close to what is there already, so no gaps stay between them.
 */
export function fitPhotos(ink, w, h, tw, th) {
  const angle = directions(ink, w, h, Math.sqrt(tw * th)), taken = new Uint8Array(w * h), out = [], reach = Math.hypot(tw, th);
  const inside = [], rim = [];
  for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) inside.push([((i + 0.5) / SIDE - 0.5) * tw, ((j + 0.5) / SIDE - 0.5) * th]);
  for (const k of [-0.3, 0, 0.3]) rim.push([k * tw, th / 2 + 1], [k * tw, -th / 2 - 1], [tw / 2 + 1, k * th], [-tw / 2 - 1, k * th]);
  const at = (x, y) => x < 0 || y < 0 || x >= w || y >= h ? -1 : Math.floor(y) * w + Math.floor(x);
  let fresh = 0; // bare ink under the photo last scored, 0..1
  const full = blur(ink, w, h, Math.max(1, Math.round(reach / 2))); // thin strokes have photos beyond both edges, wide ones need none there
  const score = (i, over1 = 0.6, off1 = 0.25 + 0.6 * Math.min(1, Math.max(0, (full[i] - 0.3) * 5))) => { // what lying on others and beyond the edge costs
    const x = i % w + 0.5, y = Math.floor(i / w) + 0.5, c = Math.cos(angle[i]), s = Math.sin(angle[i]);
    let bare = 0, over = 0, off = 0, snug = 0;
    for (const [u, v] of inside) { const p = at(x + u * c - v * s, y + u * s + v * c); if (p < 0) off++; else if (taken[p]) over++; else { bare += ink[p]; off += 1 - ink[p]; } }
    for (const [u, v] of rim) { const p = at(x + u * c - v * s, y + u * s + v * c); if (p < 0 || taken[p] || ink[p] < 0.5) snug++; }
    fresh = bare / inside.length;
    return fresh - over1 * over / inside.length - off1 * off / inside.length + 0.15 * snug / rim.length;
  };
  const put = i => {
    const x = i % w + 0.5, y = Math.floor(i / w) + 0.5, c = Math.cos(angle[i]), s = Math.sin(angle[i]); out.push([x, y, angle[i]]);
    for (let v = Math.max(0, Math.floor(y - reach / 2)); v <= Math.min(h - 1, y + reach / 2); v++) for (let u = Math.max(0, Math.floor(x - reach / 2)); u <= Math.min(w - 1, x + reach / 2); u++) {
      const dx = u + 0.5 - x, dy = v + 0.5 - y; if (Math.abs(dx * c + dy * s) <= tw / 2 && Math.abs(dy * c - dx * s) <= th / 2) taken[v * w + u] = 1;
    }
  };
  const lists = Array.from({ length: LEVELS }, () => []), level = new Int16Array(w * h).fill(-1);
  const LOW = 0.2, rate = i => { // below LOW a photo would mostly lie on others or beyond the edge
    const v = score(i), l = v < LOW || fresh < 0.12 ? -1 : Math.min(LEVELS - 1, Math.floor((v - LOW) / (1.15 - LOW) * LEVELS));
    if (l !== level[i]) { level[i] = l; if (l >= 0) lists[l].push(i); }
    return l;
  };
  for (let i = ink.length - 1; i >= 0; i--) if (ink[i] > 0.12) rate(i);
  for (let l = LEVELS - 1; l >= 0; l--) while (lists[l].length) {
    const i = lists[l].pop(); if (level[i] !== l) continue; // scored anew since
    level[i] = -1; put(i);
    const x = i % w, y = Math.floor(i / w), r = Math.ceil(reach) + 1; let top = l;
    for (let v = Math.max(0, y - r); v <= Math.min(h - 1, y + r); v++) for (let u = Math.max(0, x - r); u <= Math.min(w - 1, x + r); u++) if (level[v * w + u] >= 0) top = Math.max(top, rate(v * w + u));
    if (top > l) { l = top + 1; break; }
  }
  // Strokes much thinner than a photo score low, but have to stay complete: none of their ink may be far from a photo.
  const R = Math.max(1, Math.round(Math.min(tw, th) * 0.35)), alone = i => {
    const x = i % w, y = Math.floor(i / w);
    for (const v of [-R, 0, R]) for (const u of [-R, 0, R]) { const p = at(x + u, y + v); if (p >= 0 && taken[p]) return false; }
    return true;
  };
  const left = []; for (let i = 0; i < ink.length; i++) if (ink[i] > 0.12 && !taken[i] && alone(i)) left.push([score(i), i]);
  const over = i => { // the best place that still covers pixel i, or photos at an edge would lie mostly beyond it
    const x = i % w, y = Math.floor(i / w), r = Math.floor(reach / 2); let best = i, most = score(i, 0.2, 0.8);
    for (let v = Math.max(0, y - r); v <= Math.min(h - 1, y + r); v++) for (let u = Math.max(0, x - r); u <= Math.min(w - 1, x + r); u++) {
      const p = v * w + u, c = Math.cos(angle[p]), s = Math.sin(angle[p]), dx = x - u, dy = y - v;
      if (ink[p] <= 0.12 || Math.abs(dx * c + dy * s) > tw / 2 || Math.abs(dy * c - dx * s) > th / 2) continue;
      const now = score(p, 0.2, 0.8); if (now > most) { most = now; best = p; }
    }
    return best;
  };
  for (const [, i] of left.sort((a, b) => b[0] - a[0])) if (alone(i)) put(over(i));
  return out;
}
