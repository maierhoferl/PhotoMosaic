# Faces and details in smaller tiles

**Intent:** Faces stay coarse while every tile has the same size. Bring them out without drowning the photos in the main picture.

**Goals**
- A card "Faces and details" with one checkbox that switches everything here off. Off gives the same mosaic as before the feature; the marks stay.
- Drag ovals over faces in the preview, as many as needed. Drag moves one, a click removes it, and all of it works by keyboard.
- Tiles in a marked area shrink to a half or a quarter. Each of them shows the part of its photo that fits its spot best.
- Areas belong to the main picture, so they follow the face when crop or format change. A new main picture starts without any.
- Blocks placed and photos kept by hand stay whole.

**Non-goals:** finding faces automatically (needs a model to load; marking also works for animals and lettering).

**Constraints:** Tiles never get below 8 pixels, and beyond 400 tiles along the long side a quarter becomes a half.

**Approaches** (measured on three pictures: likeness of the face / how recognisable its photos stay)
1. Smaller tiles in marked areas plus the best crop: 0.59 to 0.70 / 0.91 to 0.96. **Chosen.** The version before: 0.45 to 0.59 / 0.84 to 0.91.
2. Let the main picture show through more in the area: 0.56 to 0.69 / 0.70 to 0.77. Drowns the photos. Added on 2026-12-27 on top of 1, as a slider: eyes were still hard to make out, and 0 % gives the old look.
3. Smaller tiles wherever there is detail: 0.50 to 0.64 / 0.85 to 0.93. Spends them on flags and patterns, too.
4. More local contrast: hardly any gain.
