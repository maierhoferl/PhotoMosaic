// The building plan for a stone mosaic: which colours to buy, how many stones of each, and sheets that show where every stone goes.
import { a4Sheets } from './pdf.js?v=7a318728';
import { STYLES, area, coloursOf, nearest } from './stones.js?v=7a318728';

/** The colours in use, most stones first, as { rgb, count }, and for every stone its colour's place in that list. dye as in paintStones(). */
export function planOf(m, dye) {
  const colours = coloursOf(m.style), n = m.start.length - 1, count = colours.map(() => 0);
  const of = Array.from({ length: n }, (_, i) => { const p = nearest([0, 1, 2].map(k => m.own[i * 3 + k] + dye * (m.dyed[i * 3 + k] - m.own[i * 3 + k])), colours); count[p]++; return p; });
  const order = [...colours.keys()].filter(p => count[p]).sort((a, b) => count[b] - count[a]), place = new Map(order.map((p, i) => [p, i]));
  return { colours: order.map(p => ({ rgb: colours[p], count: count[p] })), of: of.map(p => place.get(p)) };
}

/** The mosaic as it looks when built with just these colours. */
export function planned(m, { colours, of }) {
  const rgb = Uint8ClampedArray.from(of.flatMap(p => colours[p].rgb));
  return { ...m, own: rgb, dyed: rgb, shade: new Float32Array(of.length) };
}

const WORDS = { white: 0, grey: 1, black: 2, red: 3, orange: 4, brown: 5, beige: 6, yellow: 7, green: 8, turquoise: 9, blue: 10, purple: 11, pink: 12 };

/** A colour's name as its place in the text colourNames, and whether it is a dark (-1), plain (0) or light (1) one. */
export function nameOf([r, g, b]) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 510;
  const say = (word, light = 0.7, dark = 0.3) => [WORDS[word], l > light ? 1 : l < dark ? -1 : 0];
  if (max < 48) return [WORDS.black, 0];
  if (min > 225) return [WORDS.white, 0];
  if (d < 24) return say('grey', 0.65, 0.4);
  const h = 60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4);
  if (h < 12 || h >= 345) return l > 0.7 ? say('pink', 0.85) : say('red');
  if (h < 40) return l > 0.7 ? [WORDS.beige, 0] : max < 200 || d < 110 ? say('brown', 0.55) : say('orange');
  if (h < 66) return d < 100 && l > 0.6 ? [WORDS.beige, 0] : max < 140 ? say('brown') : say('yellow');
  if (h < 160) return say('green', 0.65);
  if (h < 195) return say('turquoise', 0.65);
  if (h < 255) return say('blue', 0.65);
  return h < 290 || l < 0.35 ? say('purple', 0.65) : say('pink', 0.8, 0.35);
}

const f = v => +v.toFixed(2);

/** The plan in w x h points as pages for buildPdf(): every stone in a pale tone of its colour with that colour's number. */
export function planPages(m, { colours, of }, w, h) {
  const kx = w / m.w, ky = h / m.h, stones = of.map((p, i) => {
    const q = []; for (let k = m.start[i]; k < m.start[i + 1]; k += 2) q.push([m.points[k] * kx, m.points[k + 1] * ky]);
    const [x, y] = [0, 1].map(k => q.reduce((s, c) => s + c[k], 0) / q.length), xs = q.map(c => c[0]), ys = q.map(c => c[1]), turn = Math.sign(area(q.flat()));
    const room = Math.min(...q.map(([a, b], k) => { const [c, d] = q[(k + 1) % q.length], l = Math.hypot(c - a, d - b); return l < 1e-6 ? Infinity : ((c - a) * (y - b) - (d - b) * (x - a)) / l * turn; })); // from the middle to the closest edge
    const text = String(p + 1), size = Math.max(1, Math.min(9, room * 1.5, room * 3 / text.length));
    return { q, x, y, text, size, p, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
  });
  const pale = colours.map(({ rgb }) => rgb.map(v => f((255 - 0.4 * (255 - v)) / 255)).join(' ')), { part } = STYLES[m.style];
  return a4Sheets(w, h, (seen, ox, oy) => {
    const out = ['0.25 w 0.45 G'], digits = ['0 g'], at = (x, y) => `${f(ox + x)} ${f(oy - y)}`;
    for (const { q, x, y, text, size, p, box: [l, t, r, b] } of stones) {
      if (r < seen.x || l > seen.x + seen.w || b < seen.y || t > seen.y + seen.h) continue;
      out.push(`${pale[p]} rg ${q.map((c, i) => `${at(...c)} ${i ? 'l' : 'm'}`).join(' ')} h B`);
      digits.push(`BT /F ${f(size)} Tf ${at(x - text.length * size * 0.278, y + size * 0.36)} Td (${text}) Tj ET`);
    }
    if (part) { // thicker lines every ten parts, to count by
      const lines = [];
      for (let i = 0; i <= m.cols; i += 10) lines.push(`${at(i * w / m.cols, 0)} m ${at(i * w / m.cols, h)} l`);
      for (let j = 0; j <= m.rows; j += 10) lines.push(`${at(0, j * h / m.rows)} m ${at(w, j * h / m.rows)} l`);
      out.push(`1 w 0.1 G ${lines.join(' ')} S`);
    }
    return [...out, ...digits].join('\n');
  });
}
