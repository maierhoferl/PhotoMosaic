// Texts of the landing pages, one per thing people search for. pages.mjs turns them into HTML, same markup as rich() in i18n.js.
// app: where the button leads, see LINKS in app.js. image and extra: [file, width, height], their alt texts are with the texts.
// ponytail: English and German only. For another language add its texts to every page here and to COMMON.

export const COMMON = {
  en: {
    ideas: 'Patterns and ideas', more: 'More ideas', steps: 'How it works', tips: 'Tips for a good result', faq: 'Common questions', app: 'All kinds of mosaics', other: 'Deutsch',
    note: 'Free. No account, no ads, no watermark. Your pictures stay on your device.',
  },
  de: {
    ideas: 'Vorlagen und Ideen', more: 'Weitere Ideen', steps: 'So geht es', tips: 'Tipps für ein gutes Ergebnis', faq: 'Häufige Fragen', app: 'Alle Arten von Mosaiken', other: 'English',
    note: 'Kostenlos. Kein Konto, keine Werbung, kein Wasserzeichen. Deine Bilder bleiben auf deinem Gerät.',
  },
};

export const LANDING = [
  {
    app: 'beads', image: ['landing/beads.jpg', 1000, 750], extra: ['landing/beads-plan.jpg', 1000, 750],
    en: {
      path: 'fuse-bead-pattern', name: 'Fuse bead pattern', title: 'Fuse Bead Pattern from a Photo, Free PDF | PhotoMosaic',
      desc: 'Turn any photo into a fuse bead pattern: a PDF in real size with numbered beads, a colour list and the number of beads you need. Free, no upload.',
      h1: 'Turn a photo into a fuse bead pattern', go: 'Create a bead pattern', alt: 'White egret with a yellow and black beak, made of fuse beads',
      lead: 'Choose a picture and get a pattern to print: every bead has a number, and a list tells you how many beads of each colour you need.',
      steps: ['**Choose a picture.** A pet, a face or a favourite character you drew yourself. The app opens with beads already selected.', '**Set the size.** “Stones per row” is the number of beads side by side. The app shows how big the finished picture will be.', '**Save the plan.** Click “Build it yourself”. You see all steps with your own picture and save the plan as a PDF. Print it at 100 %.', '**Place the beads.** Put the sheets under a clear pegboard, or count along the thicker lines that come every ten beads.'],
      extraTitle: 'What is in the PDF', extraAlt: 'Part of a printed bead pattern with a colour number on every bead',
      extraText: ['Page 1 shows the finished picture and lists all colours with the number of beads. Page 2 shows the steps. The A4 sheets that follow show the pattern in real size, 5 mm per bead, with a colour number on each one.', 'Larger pictures run over several sheets, with marks for cutting and joining them.'],
      tips: ['**Start small.** The app suggests 58 beads per row. That is 29 cm, or two square pegboards with 29 × 29 pegs side by side.', '**Crop closely.** One head filling the picture needs far fewer beads than a whole scene.', '**Prefer a plain background.** It saves colours and makes the subject stand out.'],
      faq: [['Does it work with Hama or Perler beads?', 'The size fits all common 5 mm beads. The up to 28 colours are typical ones and not matched to any brand, so pick the closest colours you have. PhotoMosaic is not connected to these brands.'], ['How many beads do I need?', 'A picture of 58 × 58 beads takes 3,364. Page 1 of the PDF lists the exact number for each colour.'], ['Is my photo uploaded?', 'No. Your browser does all the work, and the app blocks outgoing connections.']],
    },
    de: {
      path: 'buegelperlen-vorlage', name: 'Bügelperlen-Vorlage', title: 'Bügelperlen-Vorlage aus Foto erstellen, kostenlos | PhotoMosaic',
      desc: 'Mach aus deinem Foto eine Bügelperlen-Vorlage: PDF in Originalgröße mit nummerierten Perlen, Farbliste und Stückzahlen. Kostenlos und ohne Upload.',
      h1: 'Bügelperlen-Vorlage aus deinem Foto', go: 'Perlenvorlage erstellen', alt: 'Weißer Reiher mit gelb-schwarzem Schnabel aus Bügelperlen',
      lead: 'Wähle ein Bild und du bekommst eine Vorlage zum Ausdrucken: Jede Perle hat eine Nummer, und eine Liste zeigt, wie viele Perlen du von jeder Farbe brauchst.',
      steps: ['**Bild wählen.** Ein Haustier, ein Gesicht oder eine selbst gezeichnete Figur. Die App öffnet sich gleich mit Perlen.', '**Größe einstellen.** „Steine pro Reihe“ ist die Zahl der Perlen nebeneinander. Die App zeigt, wie groß das fertige Bild wird.', '**Vorlage speichern.** Klick auf „Selbst basteln“. Du siehst alle Schritte mit deinem eigenen Bild und speicherst die Vorlage als PDF. Drucke sie mit 100 %.', '**Perlen stecken.** Leg die Blätter unter eine durchsichtige Steckplatte, oder zähle an den dickeren Linien ab, die nach je zehn Perlen kommen.'],
      extraTitle: 'Das steckt im PDF', extraAlt: 'Ausschnitt einer gedruckten Perlenvorlage mit einer Farbnummer auf jeder Perle',
      extraText: ['Seite 1 zeigt das fertige Bild und listet alle Farben mit der Zahl der Perlen auf. Seite 2 zeigt die Arbeitsschritte. Die A4-Blätter danach zeigen die Vorlage in Originalgröße, 5 mm pro Perle, mit einer Farbnummer auf jeder Perle.', 'Größere Bilder verteilen sich auf mehrere Blätter, mit Marken zum Schneiden und Zusammenkleben.'],
      tips: ['**Klein anfangen.** Die App schlägt 58 Perlen pro Reihe vor. Das sind 29 cm oder zwei quadratische Steckplatten mit 29 × 29 Stiften nebeneinander.', '**Eng zuschneiden.** Ein Kopf, der das Bild füllt, braucht viel weniger Perlen als eine ganze Szene.', '**Ruhiger Hintergrund.** Er spart Farben und hebt das Motiv hervor.'],
      faq: [['Passt die Vorlage zu Perlen von Hama oder Perler?', 'Die Größe passt zu allen üblichen Perlen mit 5 mm. Die bis zu 28 Farben sind typische Farben und nicht auf eine Marke abgestimmt. Nimm also jeweils die ähnlichste, die du hast. PhotoMosaic gehört nicht zu diesen Marken.'], ['Wie viele Perlen brauche ich?', 'Ein Bild mit 58 × 58 Perlen braucht 3.364 Stück. Auf Seite 1 des PDFs steht die genaue Zahl für jede Farbe.'], ['Wird mein Foto hochgeladen?', 'Nein. Dein Browser rechnet alles selbst, und die App blockiert ausgehende Verbindungen.']],
    },
  },
  {
    app: 'stitch', image: ['landing/stitch.jpg', 1000, 750], extra: ['landing/stitch-plan.jpg', 1000, 750],
    en: {
      path: 'cross-stitch-pattern', name: 'Cross-stitch pattern', title: 'Cross-Stitch Pattern from a Photo, Free PDF | PhotoMosaic',
      desc: 'Turn your photo into a cross-stitch pattern: an enlarged PDF chart with a number for every cross, a colour list and stitch counts. Free, no upload.',
      h1: 'Turn a photo into a cross-stitch pattern', go: 'Create a cross-stitch pattern', alt: 'White ibis on a branch against a blue sky, in cross-stitch',
      lead: 'Choose a picture and get a chart to print: one numbered field per cross, with a list of all colours and how many crosses each one takes.',
      steps: ['**Choose a picture.** The app opens with cross-stitch already selected.', '**Set the number of crosses.** “Stones per row” is the number of crosses side by side. The app shows the stitched size.', '**Save the plan.** Click “Build it yourself”. You see all steps with your own picture and save the plan as a PDF.', '**Stitch.** Each field is one cross. Thicker lines every ten crosses help you count.'],
      extraTitle: 'What is in the PDF', extraAlt: 'Part of a cross-stitch chart with a colour number in every field',
      extraText: ['Page 1 shows the picture in thread colours and lists each colour with its number of crosses. Page 2 shows the steps. The A4 sheets that follow hold the chart, enlarged to 4 mm per cross so it is easy to read.', 'The chart uses numbers instead of symbols, on a pale tone of each colour.'],
      tips: ['**Know your fabric.** The size shown assumes 14-count Aida, about 5.5 crosses per centimetre. 80 crosses are then about 14 cm wide. On other fabric the chart works too, only the size changes.', '**More crosses, more detail.** Faces need more of them than flowers or simple shapes. 80 to 120 per row are a good start.', '**Choose strong contrast.** Fine differences in brightness get lost in thread.'],
      faq: [['Does the chart name DMC or Anchor colours?', 'No. It uses up to 39 typical embroidery colours without brand numbers. Hold your threads against page 1 and pick the closest.'], ['Does it include backstitch or half stitches?', 'No, only full crosses.'], ['Is my photo uploaded?', 'No. Your browser does all the work, and the app blocks outgoing connections.']],
    },
    de: {
      path: 'kreuzstich-vorlage', name: 'Kreuzstich-Vorlage', title: 'Kreuzstich-Vorlage aus Foto erstellen, kostenlos | PhotoMosaic',
      desc: 'Mach aus deinem Foto eine Kreuzstich-Vorlage: vergrößertes PDF mit einer Nummer für jedes Kreuz, Farbliste und Stichzahlen. Kostenlos, ohne Upload.',
      h1: 'Kreuzstich-Vorlage aus deinem Foto', go: 'Kreuzstich-Vorlage erstellen', alt: 'Weißer Ibis auf einem Ast vor blauem Himmel als Kreuzstichbild',
      lead: 'Wähle ein Bild und du bekommst eine Zählvorlage zum Ausdrucken: ein nummeriertes Feld pro Kreuz, dazu eine Liste aller Farben mit der Zahl der Kreuze.',
      steps: ['**Bild wählen.** Die App öffnet sich gleich mit Kreuzstich.', '**Zahl der Kreuze einstellen.** „Steine pro Reihe“ ist die Zahl der Kreuze nebeneinander. Die App zeigt die gestickte Größe.', '**Vorlage speichern.** Klick auf „Selbst basteln“. Du siehst alle Schritte mit deinem eigenen Bild und speicherst die Vorlage als PDF.', '**Sticken.** Jedes Feld ist ein Kreuz. Dickere Linien nach je zehn Kreuzen helfen beim Zählen.'],
      extraTitle: 'Das steckt im PDF', extraAlt: 'Ausschnitt einer Zählvorlage mit einer Farbnummer in jedem Feld',
      extraText: ['Seite 1 zeigt das Bild in Garnfarben und listet jede Farbe mit der Zahl der Kreuze auf. Seite 2 zeigt die Arbeitsschritte. Auf den A4-Blättern danach steht die Zählvorlage, vergrößert auf 4 mm pro Kreuz, damit sie gut lesbar ist.', 'Die Vorlage arbeitet mit Nummern statt Symbolen, auf einem hellen Ton der jeweiligen Farbe.'],
      tips: ['**Auf den Stoff achten.** Die angezeigte Größe gilt für Aida mit 14 Kreuzen pro Zoll, etwa 5,5 pro Zentimeter. 80 Kreuze sind dann rund 14 cm breit. Auf anderem Stoff klappt die Vorlage auch, nur die Größe ändert sich.', '**Mehr Kreuze, mehr Details.** Gesichter brauchen mehr davon als Blumen oder einfache Formen. 80 bis 120 pro Reihe sind ein guter Anfang.', '**Starker Kontrast.** Feine Helligkeitsunterschiede gehen im Garn verloren.'],
      faq: [['Nennt die Vorlage Farben von DMC oder Anchor?', 'Nein. Sie nutzt bis zu 39 typische Stickfarben ohne Markennummern. Halte dein Garn an Seite 1 und nimm die ähnlichste Farbe.'], ['Sind Rückstiche oder halbe Kreuze dabei?', 'Nein, nur ganze Kreuze.'], ['Wird mein Foto hochgeladen?', 'Nein. Dein Browser rechnet alles selbst, und die App blockiert ausgehende Verbindungen.']],
    },
  },
  {
    app: 'photo', image: ['mode-photo.jpg', 800, 600], extra: ['landing/number.jpg', 1000, 750],
    en: {
      path: 'photo-mosaic-gift', name: 'Photo mosaic as a gift', title: 'Photo Mosaic Gift for a Wedding or Birthday, Free | PhotoMosaic',
      desc: 'Make a photo mosaic as a gift for a wedding, birthday or farewell: many shared photos form one large picture, ready to print up to A0. Free, no upload.',
      h1: 'A photo mosaic as a gift for a wedding or birthday', go: 'Create a photo mosaic', alt: 'Flying pink bird on a blue sky, made of hundreds of small photos',
      lead: 'Many shared photos form one large picture. From a distance you see the couple or the birthday child, up close every single memory.',
      steps: ['**Choose the main picture.** A portrait of the person or the couple, with a clear subject.', '**Add photos.** Select single files or whole ZIP archives, for example an album from Google Photos or iCloud.', '**Adjust.** Swap single photos, mark faces for finer tiles, or put names and a date over the picture.', '**Save and print.** As a JPEG for a photo service, up to A0, or as a PDF on A4 sheets for your own printer.'],
      extraTitle: 'Or a number for the birthday', extraAlt: 'The number 50 made of photos on a dark background',
      extraText: ['Under “Text/Shape” your photos fill a number, a name or a short word instead of a picture. You need no main picture for that.', 'To send it as a greeting, save a short video in which the tiles fly in.'],
      tips: ['**Collect early.** Ask family and friends for photos two to three weeks ahead. Printing and delivery take time too.', '**Mix your photos.** Light and dark ones, close-ups and landscapes. The more varied they are, the clearer the main picture.', '**Print large.** The small photos are easy to make out from about 50 × 70 cm. Order a small print first to check the colours.'],
      faq: [['How many photos do I need?', 'There is no minimum. With few photos, each one appears more often. With a hundred or more it looks varied, and you can limit how often a photo repeats.'], ['Which resolution is right for printing?', '300 dpi for anything viewed up close. For large posters 150 to 200 dpi are enough.'], ['Are the photos uploaded?', 'No. Your browser does all the work, and the app blocks outgoing connections. Only you decide who sees the pictures.']],
    },
    de: {
      path: 'fotomosaik-geschenk', name: 'Fotomosaik als Geschenk', title: 'Fotomosaik als Geschenk zu Hochzeit und Geburtstag | PhotoMosaic',
      desc: 'Fotomosaik als Geschenk zu Hochzeit, Geburtstag oder Abschied: Viele gemeinsame Fotos ergeben ein großes Bild, druckfertig bis A0. Kostenlos, ohne Upload.',
      h1: 'Fotomosaik als Geschenk zu Hochzeit oder Geburtstag', go: 'Fotomosaik erstellen', alt: 'Fliegender rosa Vogel vor blauem Himmel aus Hunderten kleinen Fotos',
      lead: 'Viele gemeinsame Fotos ergeben ein großes Bild. Von Weitem siehst du das Brautpaar oder das Geburtstagskind, aus der Nähe jede einzelne Erinnerung.',
      steps: ['**Hauptbild wählen.** Ein Porträt der Person oder des Paars mit klarem Motiv.', '**Fotos hinzufügen.** Einzelne Dateien oder ganze ZIP-Archive, zum Beispiel ein Album aus Google Fotos oder iCloud.', '**Einstellen.** Tausche einzelne Fotos, markiere Gesichter für feinere Kacheln oder setz Namen und Datum auf das Bild.', '**Speichern und drucken.** Als JPEG für den Fotodienst, bis A0, oder als PDF auf A4-Blättern für den eigenen Drucker.'],
      extraTitle: 'Oder eine Zahl zum Geburtstag', extraAlt: 'Die Zahl 50 aus Fotos auf dunklem Hintergrund',
      extraText: ['Unter „Text/Form“ füllen deine Fotos eine Zahl, einen Namen oder ein kurzes Wort statt eines Bilds. Ein Hauptbild brauchst du dafür nicht.', 'Zum Verschicken als Gruß kannst du ein kurzes Video speichern, in dem die Kacheln einfliegen.'],
      tips: ['**Früh sammeln.** Bitte Familie und Freunde zwei bis drei Wochen vorher um Fotos. Auch Druck und Versand brauchen Zeit.', '**Fotos mischen.** Helle und dunkle, Nahaufnahmen und Landschaften. Je unterschiedlicher sie sind, desto klarer wird das Hauptbild.', '**Groß drucken.** Ab etwa 50 × 70 cm sind die kleinen Fotos gut zu erkennen. Bestell vorher einen kleinen Abzug, um die Farben zu prüfen.'],
      faq: [['Wie viele Fotos brauche ich?', 'Es gibt keine Mindestzahl. Bei wenigen Fotos kommt jedes öfter vor. Ab etwa hundert wirkt es abwechslungsreich, und du kannst Wiederholungen begrenzen.'], ['Welche Auflösung passt zum Drucken?', '300 dpi für alles, was man aus der Nähe ansieht. Für große Poster reichen 150 bis 200 dpi.'], ['Werden die Fotos hochgeladen?', 'Nein. Dein Browser rechnet alles selbst, und die App blockiert ausgehende Verbindungen. Nur du entscheidest, wer die Bilder sieht.']],
    },
  },
  {
    app: 'heart', image: ['landing/heart.jpg', 1000, 750], extra: ['landing/heart-whole.jpg', 1000, 750],
    en: {
      path: 'photo-heart-collage', name: 'Heart made of photos', title: 'Heart Photo Collage Maker, Free, No Upload | PhotoMosaic',
      desc: 'Make a heart out of your own photos for Valentine’s Day, an anniversary or a wedding. Save it as a picture, PDF or video. Free, no account, no upload.',
      h1: 'Make a heart out of your photos', go: 'Create a photo heart', alt: 'Heart filled with colourful photos on a dark background',
      lead: 'Your photos together fill a heart, for Valentine’s Day, an anniversary or a wedding. All you need is the photos.',
      steps: ['**Add photos.** The app opens with the heart already selected. Choose your photos or a ZIP archive.', '**Set the look.** Choose the background colour and the number of photos per row, and tint the photos in one colour if you like.', '**Swap photos.** Click a tile to put a favourite photo there.', '**Save.** As a JPEG or PDF to print, as a PNG with a transparent background, or as a short video to send.'],
      extraTitle: 'Cut to shape or made of whole photos', extraAlt: 'Heart made of whole, uncropped photos turned along its edge',
      extraText: ['“Cut to shape” gives the heart smooth edges. With “Whole photos only” no photo is cut off at the edge, and the photos turn to follow the shape.', 'A star, a circle, a number, a name or your own outline work the same way.'],
      tips: ['**Fewer photos per row.** Each photo is then larger and easier to recognise.', '**Match the background.** White looks calm in a frame, a dark one makes the colours glow.', '**Tint lightly.** A little red ties photos from different years together without hiding them.'],
      faq: [['How many photos do I need for a heart?', 'A few are enough, they then appear more than once. If every photo should appear only once, set “Most uses per photo” to 1. The app tells you how many photos that takes.'], ['Can I print the heart on a card or a shirt?', 'Yes. Save it as a PNG with a transparent background, then only the heart is printed.'], ['Are the photos uploaded?', 'No. Your browser does all the work, and the app blocks outgoing connections.']],
    },
    de: {
      path: 'herz-aus-fotos', name: 'Herz aus Fotos', title: 'Herz aus Fotos erstellen: Fotocollage kostenlos | PhotoMosaic',
      desc: 'Gestalte ein Herz aus deinen eigenen Fotos, zu Valentinstag, Jahrestag oder Hochzeit. Als Bild, PDF oder Video speichern. Kostenlos, ohne Konto und Upload.',
      h1: 'Herz aus deinen Fotos erstellen', go: 'Fotoherz erstellen', alt: 'Herz aus bunten Fotos auf dunklem Hintergrund',
      lead: 'Deine Fotos füllen zusammen ein Herz, zu Valentinstag, Jahrestag oder Hochzeit. Du brauchst nur die Fotos.',
      steps: ['**Fotos hinzufügen.** Die App öffnet sich gleich mit dem Herz. Wähle deine Fotos oder ein ZIP-Archiv.', '**Aussehen einstellen.** Wähle die Hintergrundfarbe und die Zahl der Fotos pro Reihe, und färbe die Fotos ein, wenn du magst.', '**Fotos tauschen.** Klick auf eine Kachel, um dort ein Lieblingsfoto zu zeigen.', '**Speichern.** Als JPEG oder PDF zum Drucken, als PNG mit transparentem Hintergrund oder als kurzes Video zum Verschicken.'],
      extraTitle: 'Scharf geschnitten oder aus ganzen Fotos', extraAlt: 'Herz aus ganzen Fotos, die sich am Rand nach der Form drehen',
      extraText: ['„Scharf geschnitten“ gibt dem Herz glatte Kanten. Bei „Nur ganze Fotos“ wird kein Foto am Rand abgeschnitten, und die Fotos drehen sich nach der Form.', 'Stern, Kreis, Zahl, Name oder dein eigener Umriss funktionieren genauso.'],
      tips: ['**Weniger Fotos pro Reihe.** Jedes Foto wird größer und ist besser zu erkennen.', '**Hintergrund abstimmen.** Weiß wirkt ruhig im Rahmen, ein dunkler lässt die Farben leuchten.', '**Leicht einfärben.** Ein wenig Rot verbindet Fotos aus verschiedenen Jahren, ohne sie zu verdecken.'],
      faq: [['Wie viele Fotos brauche ich für ein Herz?', 'Ein paar genügen, dann kommt jedes mehrmals vor. Soll jedes Foto nur einmal vorkommen, stell „Höchstens pro Foto“ auf 1. Die App sagt dir, wie viele Fotos dafür nötig sind.'], ['Kann ich das Herz auf eine Karte oder ein T-Shirt drucken?', 'Ja. Speichere es als PNG mit transparentem Hintergrund, dann wird nur das Herz gedruckt.'], ['Werden die Fotos hochgeladen?', 'Nein. Dein Browser rechnet alles selbst, und die App blockiert ausgehende Verbindungen.']],
    },
  },
];
