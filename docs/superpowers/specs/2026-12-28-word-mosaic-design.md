# Words made of photos, and a start screen for the modes

**Intent:** Write a short word or text on a plain background, with letters made of photos. Make the kinds of mosaic clearly distinct: choosing one, by example, is the first thing anyone sees.

**Goals**
- Start screen with three cards, each with a finished example: photo mosaic, stone mosaic, word made of photos. Nothing else of the app shows until one is chosen.
- The settings then name the mode at the top, with a button back to the start screen. Photos and settings survive the change. Each mode only shows what it uses.
- Word: text (several lines possible), font, background colour, optional tint of the photos. The word fills the sheet by itself. No main picture.
- The user chooses the edges of the letters: *cut to shape* (default, sharp letters) or *whole photos only* (stepped edges, needs many tiles).
- All file types, "Keep pictures on this device", all 11 languages.

**Non-goals:** words made of stones, colours per letter, extra text boxes on top of a word.

**Approaches**
1. Lay the photo grid only where letters are, then cover the sheet with the background, letters cut out. **Chosen**: one mask for preview, print and HTML file, sharp at any size.
2. Use the word as a main picture ("text in the mosaic"): exists already, but the background is made of photos too and letters are blurred.
3. Offer only one kind of edge: rejected, the user decides.

**Details:** photos keep their own colours unless tinted, and all are used about equally often. The background is dark by default, since light photos on white would blur the letters.
