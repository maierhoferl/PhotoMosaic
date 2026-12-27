# Mosaics of stones

**Intent:** Besides photo mosaics, turn the main picture into a classical mosaic of coloured stones, in historic and artistic styles.

**Goals**
- A switch "Kind of mosaic": photos or stones. Stones need no photos and hide everything that is only about photos.
- Seven styles at once: Roman, Byzantine, Klimt, Cubist, Gaudí, Islamic, square tiles. Each sets shape, pattern, colours and joints.
- Settings: stones per row, width of the joints, how strongly the style's colours replace the picture's.
- Crop, formats, marked areas, text and saving work as before. Faces get smaller stones without marking; marks of one's own replace the found faces.

**Non-goals:** the zoomable HTML file (it is there to look at single photos), copies of single paintings.

**Approaches**
1. Lay polygons per style in `stones.js`, computed in the worker, painted at any size. **Chosen**: free shapes, sharp at A0.
2. Tint square tiles of the photo grid: little code, but no rows along outlines and no shards.
3. A pixel filter: looks right small, blurs in print.

**How the layouts work:** Roman and Byzantine stones grow outwards from the strongest outlines, turned along them, and neighbours cut each other straight. Cubist planes come from cutting the sheet again and again, along outlines where possible. Gaudí is a Voronoi diagram with some stones broken once more. The others are grids.
