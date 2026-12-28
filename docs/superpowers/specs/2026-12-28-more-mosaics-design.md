# More mosaics, building plan, shapes and video

**Intent:** Make the app useful beyond a picture on the wall: things to build by hand, shapes for occasions, and something to share. Asked for on 2026-12-28 from a list of ideas: building plan, shapes, video and all new kinds of mosaic.

**Goals**
- Stained glass, toy bricks, beads and cross-stitch as further stone styles.
- Hexagonal tiles for photos.
- Words made of stones. Heart, star, circle and an outline of one's own besides words, from photos or stones.
- A PDF to build a stone mosaic by hand: colours with names and piece counts, numbered stones on A4 sheets.
- A short video: tiles fly in, or zoom out from one tile.

**Non-goals:** colours of a certain manufacturer, larger bricks than one stud, hexagons of several sizes, sound, video settings.

**Approaches**
1. Ready-made parts are stone styles with `part`, on a grid of whole cells. **Chosen**: export, words and plan come for free. A mode of their own would repeat all of it.
2. Hexagons are blocks `[x, y, 1]` with every other row half a tile to the left. **Chosen**: pins, matching and export keep working. Matching runs on a grid twice as fine.
3. The plan draws its polygons and digits as PDF vectors, the first page is a picture. **Chosen**: sharp and small, and the picture can show any script, which the PDF's built-in font can't.
4. Video through MediaRecorder. **Chosen**: no dependency. It records in real time, and the page has to stay in front.

**Details:** In words made of stones no stone mixes the two colours, and the Byzantine gold ground is off, or letters would drown. The outline of one's own is what is transparent or can't be reached from the edge through the background's colour. The plan rounds every stone to the closest colour of its style, and its first page shows the result.
