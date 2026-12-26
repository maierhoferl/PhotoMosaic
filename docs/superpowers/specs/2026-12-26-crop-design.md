# Zoom and crop the main picture

**Intent:** Bring a face or detail up close without cropping the picture in another program first.

**Goals**
- A frame on the main picture in the settings panel. It has the shape of the output format and moves by dragging or with the arrow keys.
- Zoom from 100 to 400 %, and a reset button. Replaces the old one-axis slider.
- Preview, matching and every export use the same crop.
- A new main picture starts uncropped. "Keep pictures on this device" stores the crop; sessions stored with the old slider keep theirs.

**Non-goals:** rotating, a frame of free shape (the custom format does that), pinch and wheel gestures.

**Constraints:** The main picture is kept at 1600 px, so 400 % leaves 400 px. Very fine grids then get softer.

**Approaches**
1. Frame on the picture in the panel. **Chosen.**
2. Drag and zoom in the preview: clicks and drags there already zoom the view, move texts and place blocks.
3. Separate crop dialog: one more step, and it hides the mosaic while adjusting.
