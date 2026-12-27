# Keep faces and details of the photos in their tiles

**Intent:** Every photo was cropped around its middle to fit the tile, which cut off faces and other important parts.

**Goals**
- A switch "Centre on faces and details" on the card "Tiles", on by default. Off gives the crop around the middle.
- Faces come first: as much of all of them as possible stays in, and large ones count for more. Without a face the part with the most detail counts, in doubt the middle.
- By hand: a click on a photo in the list, or "Crop" while swapping, opens it with a frame to drag or move with the arrow keys. This holds for every tile with that photo, also with the switch off, until it is reset. All photos stay in their tiles meanwhile.
- Preview, matching, every export and the kept session use the same crop.
- In marked areas, photos with a face or a crop set by hand are not cropped tighter any more. The main picture gets slightly less exact there.

**Non-goals:** zoom per photo, a different crop per tile.

**Constraints:** The page allows neither fetch nor WebAssembly, so the network runs in plain JavaScript and its weights are a module. Finding faces takes about 40 ms per photo. Faces turned away or very small are missed; that is what the frame is for.

**Approaches**
1. YuNet (MIT, 200 KB of weights, 270 KB as text), computed in `faces.js`, loaded with the first photo. **Chosen** on 2026-12-27.
2. pico.js: chosen first and replaced the same day. In a selfie with three large faces it was sure of none: one was cut by the edge, the others tilted. The photo then counted as one without faces and lost the heads at its top. A lower limit or turned copies of the photo did not find the cut face either.
3. MediaPipe: loads several MB of WebAssembly.
4. Detail only: no extra file, but does not know faces.

Tried on 47 photos at 256 pixels: YuNet found all three faces of that selfie and four more that pico.js had missed, with no hits on trees, fabric or backs of heads. It takes a pug for a face, which suits the purpose. `test.mjs` compares its output with the original model in ONNX Runtime.
