# Keep faces and details of the photos in their tiles

**Intent:** Every photo was cropped around its middle to fit the tile, which cut off faces and other important parts.

**Goals**
- A switch "Centre on faces and details" on the card "Tiles", on by default. Off gives the crop around the middle.
- Faces come first, as many as fit, and the largest wins. Without a face the part with the most detail counts, in doubt the middle.
- By hand: a click on a photo in the list, or "Crop" while swapping, opens it with a frame to drag or move with the arrow keys. This holds for every tile with that photo, also with the switch off, until it is reset. All photos stay in their tiles meanwhile.
- Preview, matching, every export and the kept session use the same crop.
- In marked areas, photos with a face or a crop set by hand are not cropped tighter any more. The main picture gets slightly less exact there.

**Non-goals:** zoom per photo, a different crop per tile.

**Constraints:** The page blocks every fetch, so the face data is a module. Finding faces takes about 30 ms per photo. Profiles, covered and strongly tilted faces are often missed; that is what the frame is for.

**Approaches**
1. pico.js, 240 KB of data (320 KB as text), loaded with the first photo. **Chosen.**
2. MediaPipe: finds more, but loads several MB of WebAssembly.
3. Detail only: no extra file, but does not know faces.

The limit for a face is a score of 20. On 46 photos, few of them with a frontal face, four faces of one group scored 59 to 326 and false hits up to 4. Two small or partly hidden faces scored 7 and 12 and are missed, as are faces turned away.
