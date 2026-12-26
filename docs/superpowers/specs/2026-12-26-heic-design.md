# HEIC in every browser

**Why:** iPhone photos are HEIC, and usually only Safari opens them. Everyone else got a warning asking them to convert first. Photos must still never leave the device.

**Approaches**
1. libheif as WebAssembly, copied into the repo, about 720 KB gzipped, loaded on demand. **Chosen**: fast enough for hundreds of photos.
2. libheif as plain JS, about 780 KB gzipped. Typically much slower.

**Design**
- `openImage(blob)` in `heic.js` replaces `createImageBitmap` for the main picture, the import and the full-size export. The browser tries first; libheif only takes over if that fails and the file header says HEIC.
- `heic-worker.js` decodes one photo at a time, which bounds memory. After a failure the worker is replaced.
- The file pickers also accept `.heic,.heif`. The "Use Safari" tip is gone.
- The page's Content-Security-Policy stays as it is. It does not apply to the worker, so WebAssembly needs no `'wasm-unsafe-eval'` there. If the site ever sends the policy as an HTTP header for the worker too, that has to be added.
- `test.mjs` decodes a real HEIC file.

**Limits:** slower than JPEG, HDR is flattened to normal colors. TIFF and RAW still get the warning.
