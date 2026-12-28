// The picture on the empty sheet: an eye with a halo of bands, coloured like smalti glass.
export const HALO = [[233, 181, 47], [246, 228, 178], [178, 62, 40], [233, 181, 47], [24, 122, 132], [35, 62, 158], [22, 36, 92]];
const A = 0.8, LID = 0.42, K = (A * A - LID * LID) / (2 * LID), R = LID + K; // eye shape: overlap of two circles

/** Colour at x (-1..1 across the sheet) and y (same scale). tall = height / width, n varies single tiles. */
export function eyeColor(x, y, tall, [gx, gy], n) {
  const fit = Math.min(1, tall / 0.75); x /= fit; y /= fit;
  const edge = Math.max(Math.hypot(x, y - K), Math.hypot(x, y + K)) - R; // below 0 is inside the lids
  const d = Math.hypot(x - gx * 0.2, y - gy * 0.07) / 0.36;
  let c;
  if (edge > 0) c = HALO[Math.min(HALO.length - 1, Math.floor(edge / 0.1))];
  else if (edge > -0.035) c = [20, 22, 40];
  else if (Math.hypot(x - gx * 0.2 + 0.1, y - gy * 0.07 + 0.12) < 0.06) c = [255, 255, 255];
  else if (d < 0.42) c = [14, 16, 34];
  else if (d < 0.6) c = [233, 181, 47];
  else if (d < 0.88) c = [28, 146, 156];
  else if (d < 1) c = [22, 48, 122];
  else c = edge > -0.1 ? [214, 196, 184] : [246, 242, 234];
  let h = Math.imul(n + 1, 2654435761); h = Math.imul(h ^ h >>> 15, 2246822519); // mixed twice, or rows line up as stripes
  const shade = 0.86 + 0.24 * ((h ^ h >>> 13) >>> 0) / 2 ** 32;
  return c.map(v => Math.min(255, Math.round(v * shade)));
}
