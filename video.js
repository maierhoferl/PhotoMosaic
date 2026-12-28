// Two short films of a finished mosaic: its tiles fly in, or the view moves from one tile back to the whole sheet.
// ponytail: recorded while it plays, so a film takes as long as it runs. WebCodecs would be faster, but needs a muxer of our own.

const TYPES = [['video/mp4;codecs=avc1.640028', 'mp4'], ['video/mp4', 'mp4'], ['video/webm;codecs=vp9', 'webm'], ['video/webm', 'webm']];
/** What this browser can record, as [type, file ending], or undefined. */
export const videoType = () => HTMLCanvasElement.prototype.captureStream && globalThis.MediaRecorder && TYPES.find(([type]) => MediaRecorder.isTypeSupported(type));

/** Up to 1080 x 1920 in the sheet's proportions. Encoders want even numbers. */
export function videoSize(W, H) {
  const k = Math.min(1080 / Math.min(W, H), 1920 / Math.max(W, H));
  return [W, H].map(v => Math.max(16, 2 * Math.round(v * k / 2)));
}

const clamp = v => Math.min(1, Math.max(0, v));
const smooth = v => v * v * (3 - 2 * v);

/**
 * The part of the sheet to see when it is enlarged z times on the way from z0 at x, y (its centre, as fractions) to the whole: left and top
 * edge as fractions, 1 / z wide and high. What is seen at z always lies inside what is seen at any smaller z.
 */
export function viewAt(z, z0, x, y) {
  const at = v => { const c = Math.min(1 - 0.5 / z0, Math.max(0.5 / z0, v)); return 0.5 + (c - 0.5) * (1 - 1 / z) / (1 - 1 / z0) - 0.5 / z; };
  return z0 > 1 ? [at(x), at(y)] : [0, 0];
}

/** Plays draw(second) on the canvas and returns the film. */
async function record(canvas, type, seconds, draw, progress) {
  const film = new MediaRecorder(canvas.captureStream(30), { mimeType: type, videoBitsPerSecond: 12e6 }), parts = [];
  const ended = new Promise((ok, fail) => { film.onstop = ok; film.onerror = e => fail(e.error ?? new Error('video')); });
  film.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
  const hidden = () => { if (film.state !== 'inactive') film[document.hidden ? 'pause' : 'resume'](); }; // nothing is drawn while another tab is in front
  draw(0); film.start(); document.addEventListener('visibilitychange', hidden); hidden();
  try {
    await Promise.race([ended, new Promise(done => {
      let at = 0, last = performance.now();
      const step = now => {
        at += Math.min(0.1, Math.max(0, now - last) / 1000); last = now;
        draw(Math.min(at, seconds)); progress(Math.min(1, at / seconds));
        if (at < seconds) requestAnimationFrame(step); else done();
      };
      requestAnimationFrame(step);
    })]);
    if (film.state !== 'inactive') film.stop();
    await ended;
  } finally { document.removeEventListener('visibilitychange', hidden); }
  if (!parts.length) throw new Error('video');
  return new Blob(parts, { type: type.split(';')[0] });
}

const MOST = 1500; // pieces in the air, more would make the film stutter

/** Tiles as corner lists x, y, x, y ... on a W x H sheet, neighbours joined where there are too many. Each piece: { tiles, x, y, w, h }. */
export function piecesOf(tiles, W, H, most = MOST) {
  const groups = new Map(), cell = Math.sqrt(W * H / most) * 1.05;
  tiles.forEach((p, i) => {
    let x = 0, y = 0; for (let k = 0; k < p.length; k += 2) { x += p[k] * 2 / p.length; y += p[k + 1] * 2 / p.length; }
    const key = tiles.length <= most ? i : `${Math.floor(x / cell)} ${Math.floor(y / cell)}`;
    if (!groups.has(key)) groups.set(key, []); groups.get(key).push(p);
  });
  return [...groups.values()].map(list => {
    let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
    for (const p of list) for (let k = 0; k < p.length; k += 2) { l = Math.min(l, p[k]); r = Math.max(r, p[k]); t = Math.min(t, p[k + 1]); b = Math.max(b, p[k + 1]); }
    return { tiles: list, x: l, y: t, w: r - l, h: b - t };
  });
}

const FLY = 6.2, FLIGHT = 1, HOLD = 1.8;

/** picture: canvas with the finished mosaic. tiles: corner lists on it. ground: colour of the empty sheet. */
export function flyIn(picture, tiles, ground, type, progress) {
  const { width: W, height: H } = picture, make = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; const ctx = c.getContext('2d', { alpha: false }); ctx.fillStyle = ground; ctx.fillRect(0, 0, W, H); return ctx; };
  const ctx = make(), landed = make(), far = Math.hypot(W, H) * 0.7;
  const pieces = piecesOf(tiles, W, H).map(p => {
    const path = new Path2D(), cx = p.x + p.w / 2, cy = p.y + p.h / 2, a = Math.random() * 2 * Math.PI;
    for (const q of p.tiles) { for (let k = 0; k < q.length; k += 2) path[k ? 'lineTo' : 'moveTo'](q[k] - cx, q[k + 1] - cy); path.closePath(); }
    return { ...p, path, cx, cy, fromX: W / 2 + far * Math.cos(a), fromY: H / 2 + far * Math.sin(a), turn: (Math.random() - 0.5) * 5, start: 0.3 + (FLY - FLIGHT - 0.3) * Math.random() ** 0.8 };
  }).sort((a, b) => a.start - b.start);
  const put = (to, p, q) => { // q: 0 off the sheet to 1 in place
    const e = 1 - (1 - q) ** 3, k = 1 + 1.6 * (1 - e), x = Math.max(0, p.x), y = Math.max(0, p.y), w = Math.min(W, p.x + p.w) - x, h = Math.min(H, p.y + p.h) - y;
    if (w <= 0 || h <= 0) return;
    to.save(); to.translate(p.fromX + e * (p.cx - p.fromX), p.fromY + e * (p.cy - p.fromY)); to.rotate(p.turn * (1 - e)); to.scale(k, k);
    to.clip(p.path); to.drawImage(picture, x, y, w, h, x - p.cx, y - p.cy, w, h); to.restore();
  };
  let next = 0; // the first piece that has not landed yet: all fly equally long
  return record(ctx.canvas, type, FLY + HOLD, s => {
    while (next < pieces.length && pieces[next].start + FLIGHT <= s) put(landed, pieces[next++], 1);
    ctx.drawImage(landed.canvas, 0, 0);
    for (let i = next; i < pieces.length && pieces[i].start < s; i++) put(ctx, pieces[i], (s - pieces[i].start) / FLIGHT);
    if (s > FLY) { ctx.globalAlpha = clamp((s - FLY) / 0.4); ctx.drawImage(picture, 0, 0); ctx.globalAlpha = 1; } // without the fine seams
  }, progress);
}

const START = 0.8, WAY = 6.5;

/** paint(z, left, top) returns the sheet from there on, enlarged z times, on a canvas of its own with twice the film's pixels. z0, x, y: where to begin, see viewAt(). */
export async function zoomOut([W, H], z0, x, y, paint, type, progress) {
  const levels = []; // one per doubling: each serves the stretch from its own z to twice that
  for (let z = 1; z < z0; z *= 2) levels.push([z, ...viewAt(z, z0, x, y), await paint(z, ...viewAt(z, z0, x, y))]);
  if (!levels.length) levels.push([1, 0, 0, await paint(1, 0, 0)]);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d', { alpha: false }); ctx.imageSmoothingQuality = 'high';
  try {
    return await record(c, type, START + WAY + HOLD, s => {
      const z = Math.max(1, z0 ** (1 - smooth(clamp((s - START) / WAY)))), [l, t] = viewAt(z, z0, x, y), [k, u, v, from] = levels.findLast(a => a[0] <= z);
      const { width: w, height: h } = from;
      ctx.drawImage(from, (l - u) * k * w, (t - v) * k * h, w * k / z, h * k / z, 0, 0, W, H);
    }, progress);
  } finally { for (const [, , , from] of levels) from.width = from.height = 0; }
}
