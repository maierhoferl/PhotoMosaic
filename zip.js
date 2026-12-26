// Minimal ZIP reader: only lists the archive up front and unpacks single images on demand,
// so archives larger than memory work. Handles ZIP64, which Google exports use.

// TIFF, RAW and the like are listed although most browsers can't open them: the page then warns instead of dropping them silently.
const IMAGE = /\.(jpe?g|png|webp|gif|avif|bmp|hei[cf]|tiff?|jxl|dng|cr[23]|nef|arw|raf|orf|rw2)$/i;
const view = async (blob, from, to) => new DataView(await blob.slice(from, to).arrayBuffer());

/** Returns [{ name, open() -> Promise<Blob> }] for every image in the archive. */
export async function listZipImages(zip) {
  const tailStart = Math.max(0, zip.size - 65557), tail = await view(zip, tailStart, zip.size); // 22 bytes + max comment
  let e = tail.byteLength - 22;
  while (e >= 0 && tail.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('not a ZIP');
  let size = tail.getUint32(e + 12, true), start = tail.getUint32(e + 16, true);
  if (e >= 20 && tail.getUint32(e - 20, true) === 0x07064b50) {
    const at = Number(tail.getBigUint64(e - 12, true)), d = await view(zip, at, at + 56);
    if (d.getUint32(0, true) !== 0x06064b50) throw new Error('broken ZIP64');
    size = Number(d.getBigUint64(40, true)); start = Number(d.getBigUint64(48, true));
  }

  const dir = await view(zip, start, start + size), images = [];
  for (let p = 0; p + 46 <= dir.byteLength;) {
    if (dir.getUint32(p, true) !== 0x02014b50) throw new Error('broken ZIP directory');
    const flags = dir.getUint16(p + 8, true), method = dir.getUint16(p + 10, true);
    const nameLen = dir.getUint16(p + 28, true), extraLen = dir.getUint16(p + 30, true), commentLen = dir.getUint16(p + 32, true);
    let packed = dir.getUint32(p + 20, true), offset = dir.getUint32(p + 42, true);
    const fullSize = dir.getUint32(p + 24, true);
    const path = new TextDecoder().decode(new Uint8Array(dir.buffer, p + 46, nameLen));
    const extraEnd = p + 46 + nameLen + extraLen;
    for (let x = p + 46 + nameLen; x + 4 <= extraEnd; x += 4 + dir.getUint16(x + 2, true)) {
      if (dir.getUint16(x, true) !== 1) continue; // ZIP64 field: holds only the values that overflowed, in this order
      let q = x + 4;
      if (fullSize === 0xFFFFFFFF) q += 8;
      if (packed === 0xFFFFFFFF) { packed = Number(dir.getBigUint64(q, true)); q += 8; }
      if (offset === 0xFFFFFFFF) offset = Number(dir.getBigUint64(q, true));
    }
    p = extraEnd + commentLen;

    const name = path.split('/').pop();
    if (!IMAGE.test(name) || name.startsWith('._')) continue; // '._x.jpg' is macOS metadata, not a picture
    images.push({ name, open: async () => {
      if (flags & 1) throw new Error('encrypted');
      const local = await view(zip, offset, offset + 30);
      const from = offset + 30 + local.getUint16(26, true) + local.getUint16(28, true), body = zip.slice(from, from + packed);
      if (method === 0) return body;
      if (method !== 8) throw new Error('unknown compression');
      return new Response(body.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
    } });
  }
  return images;
}
