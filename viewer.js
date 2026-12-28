// The zoomable mosaic as one HTML file that works offline. viewer() is not run here: its source goes into that file.

const CSS = `
html, body { margin: 0; height: 100%; overflow: hidden; background: #24262e; color: #fff; font: 16px/1.4 system-ui, sans-serif; }
#base { position: absolute; inset: 0; margin: auto; max-width: 100%; max-height: 100%; }
canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; cursor: grab; outline: 0; }
canvas:active { cursor: grabbing; } canvas:focus-visible { box-shadow: inset 0 0 0 3px #e9b52f; }
nav { position: absolute; bottom: 16px; left: 50%; transform: translateX(-50%); display: flex; gap: 8px; }
button { min-width: 44px; min-height: 44px; padding: 0 14px; font: inherit; font-weight: 600; white-space: nowrap; color: #fff; background: #16245c; border: 1px solid #c3cdf2; border-radius: 4px; cursor: pointer; }
button:focus-visible { outline: 3px solid #e9b52f; outline-offset: 2px; }
#hint { position: absolute; top: 16px; left: 50%; transform: translateX(-50%); width: max-content; max-width: calc(100% - 32px); box-sizing: border-box; margin: 0; padding: 8px 14px; background: #0f1840; border-radius: 4px; pointer-events: none; }
dialog { padding: 0; border: 0; background: none; max-width: none; max-height: none; } dialog::backdrop { background: #000c; }
dialog img { display: block; width: 94vw; height: 90vh; object-fit: contain; }
dialog button { position: fixed; top: 16px; inset-inline-end: 16px; }
[hidden] { display: none !important; }`;

/** Runs in the exported file, so it may use nothing from outside but D. */
function viewer(D) {
  const $ = id => document.getElementById(id), base = $('base'), canvas = $('view'), ctx = canvas.getContext('2d', { alpha: false });
  const load = src => { const i = new Image(); i.onload = () => draw(); i.src = src; return i; };
  const photos = [], layers = D.layers.map(([mode, src]) => [mode, load(src)]), text = D.text && load(D.text);
  const ready = i => i?.complete && i.naturalWidth > 0;
  let k = 1, ox = 0, oy = 0, dpr = 1, frame = 0, fitted = true; // sheet to screen in device pixels
  for (const id of ['view', 'nav', 'hint']) $(id).hidden = false;
  base.hidden = true;

  const fit = () => Math.min(canvas.width / D.w, canvas.height / D.h);
  const closest = () => Math.max(fit(), Math.min(canvas.width, canvas.height) / D.tile);
  function settle() { // nothing smaller than the whole sheet, no gap at an edge that could be filled
    k = Math.min(closest(), Math.max(fit(), k)); fitted = k <= fit() * 1.0001;
    const hold = (o, size, room) => size <= room ? (room - size) / 2 : Math.min(0, Math.max(room - size, o));
    ox = hold(ox, D.w * k, canvas.width); oy = hold(oy, D.h * k, canvas.height);
    draw();
  }
  function zoom(by, x = canvas.width / 2, y = canvas.height / 2) {
    $('hint').hidden = true;
    const next = Math.min(closest(), Math.max(fit(), k * by));
    ox = x - (x - ox) * next / k; oy = y - (y - oy) * next / k; k = next; settle();
  }
  function resize() {
    dpr = window.devicePixelRatio || 1;
    const x = (canvas.width / 2 - ox) / k, y = (canvas.height / 2 - oy) / k;
    canvas.width = Math.round(innerWidth * dpr); canvas.height = Math.round(innerHeight * dpr);
    if (fitted) k = 0; else { ox = canvas.width / 2 - x * k; oy = canvas.height / 2 - y * k; }
    settle();
  }

  function outline(flat, l, t, w, h) { // a hexagon, flat: 1 at the top, 2 at the bottom of the sheet, 3 both
    const r = l + w, b = t + h, m = l + w / 2, q = h / 4, p = [...flat & 1 ? [l, t, r, t] : [l, t + q, m, t, r, t + q], ...flat & 2 ? [r, b, l, b] : [r, b - q, m, b, l, b - q]];
    for (let i = 0; i < p.length; i += 2) ctx[i ? 'lineTo' : 'moveTo'](p[i], p[i + 1]);
    ctx.closePath();
  }

  function draw() { cancelAnimationFrame(frame); frame = requestAnimationFrame(paint); }
  function paint() {
    const { width: W, height: H } = canvas, sheet = [ox, oy, D.w * k, D.h * k];
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#24262e'; ctx.fillRect(0, 0, W, H);
    if (!ready(base)) return;
    ctx.drawImage(base, ...sheet);
    // Closer up the overview gets blurred. From there on the photos themselves lie on top, toned the same way.
    if (k < 1 || D.tile * k < 64 || !layers.every(l => ready(l[1]))) return;
    const seen = [];
    for (const t of D.tiles) {
      const [x, y, w, h, p] = t, a = Math.round(x * k + ox), b = Math.round(y * k + oy), c = Math.round((x + w) * k + ox) - a, d = Math.round((y + h) * k + oy) - b;
      if (a > W + c / 2 || b > H + d / 2 || a + c * 1.5 < 0 || b + d * 1.5 < 0) continue; // tilted photos reach beyond their tile
      if (ready(photos[p] ??= load(D.photos[p]))) seen.push([t, a, b, c, d]);
    }
    if (!seen.length) return;
    ctx.save(); ctx.beginPath(); ctx.rect(...sheet); ctx.clip();
    if (!D.free) { ctx.beginPath(); for (const [t, a, b, c, d] of seen) if (t.length > 10) outline(t[10], a, b, c, d); else ctx.rect(a, b, c, d); ctx.clip(); }
    for (const [[, , , , p, angle, grow, mul, scr, part, flat], a, b, c, d] of seen) {
      const i = photos[p], iw = i.naturalWidth, ih = i.naturalHeight, cw = Math.min(iw, ih * D.aspect), ch = Math.min(ih, iw / D.aspect);
      const r = [-c * grow / 2, -d * grow / 2, c * grow, d * grow];
      ctx.save(); ctx.setTransform(1, 0, 0, 1, a + c / 2, b + d / 2); ctx.rotate(angle);
      if (angle) { ctx.shadowColor = '#0008'; ctx.shadowBlur = Math.min(D.tile * k, c) * 0.12; }
      if (flat !== undefined) {
        ctx.beginPath(); outline(flat, r[0] - 0.5, r[1] - 0.5, r[2] + 1, r[3] + 1);
        if (angle) { ctx.fill(); ctx.shadowColor = 'transparent'; }
        ctx.clip();
      }
      ctx.drawImage(i, ...part ? [part[0] * iw, part[1] * ih, part[2] * iw, part[3] * ih] : [(iw - cw) / 2, (ih - ch) / 2, cw, ch], ...r); ctx.shadowColor = 'transparent';
      if (mul) { ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = mul; ctx.fillRect(...r); }
      if (scr) { ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = scr; ctx.fillRect(...r); }
      ctx.restore();
    }
    for (const [mode, map] of layers) { ctx.globalCompositeOperation = mode; ctx.drawImage(map, ...sheet); }
    ctx.globalCompositeOperation = 'source-over';
    if (ready(text)) ctx.drawImage(text, ...sheet);
    ctx.restore();
  }

  function open(x, y) {
    const u = (x - ox) / k, v = (y - oy) / k, hits = D.tiles.filter(([a, b, w, h]) => u >= a && u < a + w && v >= b && v < b + h);
    const off = ([a, b, w, h]) => Math.hypot(u - a - w / 2, v - b - h / 2), t = hits.sort((a, b) => off(a) - off(b))[0]; // the rects around hexagons overlap
    if (!t || u < 0 || v < 0 || u > D.w || v > D.h) return;
    $('photo').src = D.photos[t[4]]; $('large').showModal();
  }

  const fingers = new Map(), at = e => [e.clientX * dpr, e.clientY * dpr];
  let moved = false;
  const middle = () => { // centre of all fingers, and how far apart they are
    const all = [...fingers.values()], x = all.reduce((s, f) => s + f[0], 0) / all.length, y = all.reduce((s, f) => s + f[1], 0) / all.length;
    return [x, y, all.length > 1 ? Math.hypot(all[0][0] - all[1][0], all[0][1] - all[1][1]) : 0];
  };
  let start = null;
  canvas.onpointerdown = e => {
    if (e.button) return;
    if (!fingers.size) { moved = false; start = at(e); } else moved = true;
    fingers.set(e.pointerId, at(e)); canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = e => {
    if (!fingers.has(e.pointerId)) return;
    const now = at(e);
    if (!moved && Math.hypot(now[0] - start[0], now[1] - start[1]) < 6 * dpr) return; // a tap is never quite still
    const [x, y, d] = middle(); moved = true; fingers.set(e.pointerId, now);
    const [u, v, f] = middle(); ox += u - x; oy += v - y; $('hint').hidden = true;
    if (d && f) zoom(f / d, u, v); else settle();
  };
  canvas.onpointerup = canvas.onpointercancel = e => { fingers.delete(e.pointerId); };
  canvas.onclick = e => { if (!moved) open(...at(e)); }; // not on pointerup: the click that follows a touch would close the photo again
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    zoom(Math.exp(-Math.max(-60, Math.min(60, e.deltaY * (e.deltaMode ? 20 : 1))) * (e.ctrlKey ? 0.01 : 0.004)), ...at(e));
  }, { passive: false });
  for (const g of ['gesturestart', 'gesturechange']) addEventListener(g, e => e.preventDefault()); // Safari would zoom the page
  canvas.onkeydown = e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const step = 80 * dpr, act = {
      ArrowLeft: () => { ox += step; }, ArrowRight: () => { ox -= step; }, ArrowUp: () => { oy += step; }, ArrowDown: () => { oy -= step; },
      '+': () => zoom(1.4), '=': () => zoom(1.4), '-': () => zoom(1 / 1.4), 0: () => { k = 0; }, Enter: () => open(canvas.width / 2, canvas.height / 2),
    }[e.key];
    if (act) { e.preventDefault(); act(); if (e.key !== 'Enter') settle(); }
  };
  $('in').onclick = () => zoom(1.6); $('out').onclick = () => zoom(1 / 1.6); $('all').onclick = () => { k = 0; settle(); };
  $('large').onclick = () => $('large').close();
  base.addEventListener('load', draw); addEventListener('resize', resize); resize();
}

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/** Short side of the photos in the file: 512 px, less from 150 photos on, so the file stays easy to send. */
export const photoSide = n => Math.round(Math.min(512, Math.max(256, 512 * Math.sqrt(150 / n))));

/**
 * base, photos, layers and text are data: addresses. tiles: [x, y, w, h, photo, angle, enlargement, multiply colour, screen colour, part of the photo or 0],
 * hexagons with one more number, see outline(),
 * free: photos may reach beyond their rect. All in pixels of the w x h overview, in the order they were painted. words: title, hint, zoomIn, zoomOut, all, close.
 */
export function viewerPage({ base, ...data }, words, lang, dir) {
  const w = Object.fromEntries(Object.entries(words).map(([k, v]) => [k, esc(v)]));
  return new Blob([`<!doctype html>
<html lang="${lang}" dir="${dir}">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${w.title}</title>
<style>${CSS}</style>
<img id="base" alt="${w.title}" src="`, base, `">
<canvas id="view" tabindex="0" role="application" aria-label="${w.title}" aria-describedby="hint" hidden></canvas>
<p id="hint" hidden>${w.hint}</p>
<nav id="nav" hidden><button id="out" aria-label="${w.zoomOut}">−</button><button id="all">${w.all}</button><button id="in" aria-label="${w.zoomIn}">+</button></nav>
<dialog id="large"><img id="photo" alt=""><button>${w.close}</button></dialog>
<script>(${viewer})(`, JSON.stringify(data).replace(/</g, '\\u003c'), `)</script>
</html>
`], { type: 'text/html' });
}
