// Finds faces with pico.js (pico/). It is only loaded with the first photo. Mostly frontal faces, not profiles.

let finder = null;

const load = async () => {
  const [{ default: pico }, { default: cascade }] = await Promise.all([import('./pico/pico.mjs'), import('./pico/facefinder.mjs')]);
  return { pico, classify: pico.unpack_cascade(Int8Array.from(atob(cascade), c => c.charCodeAt(0))) };
};

const SURE = 20; // summed score of all hits on one face, less is often foliage or fabric

/** Faces in RGBA pixels with hair and chin as [left, top, right, bottom] in fractions, largest first. */
export async function findFaces(data, w, h) {
  const { pico, classify } = await (finder ??= load());
  const pixels = new Uint8Array(w * h);
  for (let i = 0; i < pixels.length; i++) pixels[i] = (2 * data[i * 4] + 7 * data[i * 4 + 1] + data[i * 4 + 2]) / 10;
  const hits = pico.run_cascade({ pixels, nrows: h, ncols: w, ldim: w }, classify, { shiftfactor: 0.1, scalefactor: 1.1, minsize: 24, maxsize: Math.min(w, h) });
  const part = v => Math.min(1, Math.max(0, v));
  return pico.cluster_detections(hits, 0.2).filter(f => f[3] > SURE).sort((a, b) => b[2] - a[2])
    .map(([y, x, s]) => [part((x - 0.55 * s) / w), part((y - 0.7 * s) / h), part((x + 0.55 * s) / w), part((y + 0.6 * s) / h)]);
}
