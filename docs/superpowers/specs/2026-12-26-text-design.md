# Text on or in the mosaic

**Intent:** Let people add words (a name, a greeting) to their mosaic without a second program.

**Goals**
- Any number of text boxes, placed freely by dragging or with the arrow keys, several lines possible.
- Per box: text, font, colour, size, rotation, and a mode:
  - *Over the mosaic*: sharp text on the finished tiles, with a thin contrasting outline.
  - *In the mosaic*: the text becomes part of the main picture, so the photos form the letters.
- Preview and export show the same result.
- Positions and sizes are relative to the sheet, so they survive a change of format.
- "Keep pictures on this device" stores the texts too. All 11 languages.

**Non-goals:** shipped web fonts, effects, curved text, rich text inside a box.

**Constraints:** No downloads (CSP blocks them). Matching compares 4 × 4 fields per tile, so text in the mosaic is only readable when large and short. The app says so next to the mode.

**Approaches**
1. Draw text on the canvas with one function for preview, export and main picture. **Chosen.**
2. HTML text boxes over the preview: export would have to rebuild the layout, and "in the mosaic" would not work.

Fonts: about 8 system font stacks (chosen: no download, every script covered, looks differ slightly per device) over bundled fonts (same everywhere, but megabytes and separate files for Chinese, Arabic, Hindi and others).

**Left to the builder:** exact font stacks, slider ranges, selection styling.
