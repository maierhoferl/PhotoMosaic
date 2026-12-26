# Swap tiles, control repeats, zoomable HTML file

**Intent:** One wrong photo should not spoil an otherwise good mosaic, copies of a photo should not catch the eye, and a finished mosaic should be fun to explore for people without the app.

**Goals**
- Swap: a switch on the preview. A click on a tile opens all photos, best match first. The chosen photo stays in place, even after shuffling, until it is released. The photo already there can be kept too. All other tiles stay as they are.
- Repeats: distance between copies and most uses per photo. "Automatic" is the previous behaviour.
- HTML: a file type that zooms by wheel, pinch, buttons and keys, works offline and shows a tapped photo large.

**Rules**
- Kept photos win over the repeat limits.
- Too few photos for the limit: the mosaic is still made, uses are spread evenly, and a hint names the number needed. Too few for the distance: copies lie as far apart as possible.
- The HTML file holds each photo in use once, at most 512 px on its short side, less when there are many. It holds no file names, and its own policy blocks every network access. The hint next to the file type says that recipients can view and save every photo used.

**Non-goals:** uploading or hosting the file, cropping single tiles, undo.

**Approaches**
1. Swapping: photos attached to the hand-placed blocks (**chosen**, they already survive grid changes and get stored), or a separate list of locks with its own collision rules.
2. HTML: an overview picture plus every photo once, drawn on top when zoomed in (**chosen**), or one huge picture, which is larger and still blurred up close.
