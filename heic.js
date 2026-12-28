// HEIC for browsers that can't open it themselves. The decoder (libheif/) is only loaded when such a photo turns up.

const BRANDS = ['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'mif1', 'msf1'];

/** Goes by the first 12 bytes, because names and types are often wrong. */
export function isHeic(bytes) {
  const s = String.fromCharCode(...bytes.subarray(4, 12));
  return s.startsWith('ftyp') && BRANDS.includes(s.slice(4));
}

/** Decodes the main picture of a HEIC file, already rotated: { data: RGBA, width, height }. */
export async function decodeHeic(lib, bytes) {
  const decoder = new lib.HeifDecoder(), images = decoder.decode(bytes);
  try {
    const image = images.find(i => i.is_primary()) ?? images[0];
    if (!image) throw new Error('no picture in HEIC');
    const width = image.get_width(), height = image.get_height();
    return await new Promise((ok, fail) => image.display({ data: new Uint8ClampedArray(width * height * 4), width, height }, r => r ? ok(r) : fail(new Error('broken HEIC'))));
  } finally { images.forEach(i => i.free()); lib.heif_context_free(decoder.decoder); }
}

let worker = null, queue = Promise.resolve();

const inWorker = blob => new Promise((ok, fail) => {
  worker ??= new Worker(new URL('heic-worker.js?v=23f5cfa1', import.meta.url), { type: 'module' });
  // a crashed decoder stays broken: the next photo gets a new one
  const broken = () => { worker.terminate(); worker = null; fail(new Error('HEIC')); };
  worker.onerror = broken;
  worker.onmessage = ({ data }) => data ? ok(data) : broken();
  worker.postMessage(blob);
});

/** createImageBitmap that also opens HEIC. One HEIC at a time, a 48 MP photo needs hundreds of MB. */
export async function openImage(blob) {
  try { return await createImageBitmap(blob); } catch (e) {
    if (!isHeic(new Uint8Array(await blob.slice(0, 12).arrayBuffer()))) throw e;
    const result = queue.then(() => inWorker(blob));
    queue = result.catch(() => {});
    return result;
  }
}
