# PhotoMosaic: Fotomosaik kostenlos erstellen

**[Direkt im Browser öffnen](https://maierhoferl.github.io/PhotoMosaic/de/)** · [English](https://maierhoferl.github.io/PhotoMosaic/)

**Werbefrei. Lokal. Privat. Leistungsstark.** Kein Upload, kein Konto, kein Wasserzeichen.

Baut aus einem Hauptbild und beliebig vielen Fotos ein druckfähiges Mosaik. Alles läuft im Browser, kein Bild verlässt das Gerät.

- Hauptbild zoomen (bis 400 %) und Ausschnitt per Rahmen verschieben
- Kacheln einheitlich oder gemischt mit größeren Blöcken (2 × 2, 3 × 3, 4 × 4), Flächenanteil einstellbar, einzelne Blöcke per Klick in die Vorschau setzbar
- Gesichter und Details: Bereiche in der Vorschau markieren, dort werden die Kacheln bis auf ein Viertel kleiner und zeigen den passendsten Ausschnitt ihres Fotos. Wie stark das Hauptbild dort durchscheint, ist eigens einstellbar. Abwählbar, die Markierungen bleiben erhalten
- Fotos werden auf Gesichter oder das auffälligste Detail zentriert, damit beim Zuschnitt auf die Kachel nichts Wichtiges fehlt (abschaltbar). Klick auf ein Foto in der Liste oder „Ausschnitt“ beim Tauschen verschiebt den Bildausschnitt von Hand. Passen nicht alle Gesichter hinein, bleibt möglichst viel von allen sichtbar, große zählen mehr. Gesichter findet das kleine neuronale Netz YuNet, gerechnet in `faces.js`, Gewichte in `yunet/` (MIT, Lizenz liegt daneben)
- Fotos auf Wunsch zufällig gedreht und überlappend, wie lose hingelegte Abzüge
- Hauptbild scheint auf Wunsch durch: feine Konturen erscheinen auch innerhalb der Kacheln, Stärke einstellbar
- Einzelne Kacheln tauschen: „Fotos tauschen“ einschalten, Kachel anklicken, anderes Foto wählen oder das jetzige festhalten. Der Rest des Mosaiks bleibt
- Wiederholungen steuern: Abstand zwischen gleichen Fotos und Höchstzahl pro Foto
- Zoombares Mosaik als eine HTML-Datei zum Teilen: läuft offline in jedem Browser, Foto antippen zeigt es groß. Sie enthält alle verwendeten Fotos (verkleinert), Empfänger können sie also ansehen und speichern
- Speichern als JPEG, PNG, WebP (nicht in Safari) oder PDF in Originalgröße, dazu PDF-Poster auf A4-Blättern mit Schnittmarken für den Drucker daheim
- Beliebig viele Textfelder, frei platzierbar, in acht Schriftarten: scharf über dem Mosaik oder aus den Fotos geformt. Genutzt werden Systemschriften, das Aussehen hängt daher leicht vom Gerät ab
- Fotos einzeln oder als ZIP (z. B. Export aus Google Fotos oder iCloud), Anleitung in der App
- HEIC-Fotos (iPhone) in jedem Browser: Kann der Browser sie nicht selbst öffnen, lädt die App den Decoder aus `libheif/` nach (libheif-js 1.23.7, `libheif-bundle.mjs` unverändert, LGPL-3.0, Lizenz liegt daneben)
- Oberfläche in 11 Sprachen (Englisch, Chinesisch, Hindi, Spanisch, Französisch, Arabisch, Bengalisch, Portugiesisch, Russisch, Urdu, Deutsch), Texte in `lang/`. Neue Sprache: Datei dort anlegen, in `i18n.js` eintragen, `node pages.mjs`
- Suchmaschinen: `node pages.mjs` schreibt Texte und Meta-Angaben in `index.html`, eine Seite je Sprache (`de/`, `fr/` …) und `sitemap.xml`. Nach jeder Änderung ausführen, auch an Skripten oder `style.css`: Das Skript hängt dabei eine neue Versionsnummer (`?v=…`) an alle Adressen, damit Browser keine alten Dateien aus dem Cache nehmen. `node test.mjs` schlägt fehl, wenn das vergessen wurde. Adresse der Website steht oben in `pages.mjs`
- Auf Wunsch (Schalter in den Einstellungen, standardmäßig aus) bleiben Hauptbild, verkleinerte Fotos und Einstellungen lokal im Browser (IndexedDB). Beim nächsten Öffnen fragt die App: weiterverwenden oder löschen
- Fotozahl ohne festes Limit, Grenze ist der Arbeitsspeicher
- Lokal starten: `python3 -m http.server`, dann http://localhost:8000 öffnen (per Doppelklick auf `index.html` laden die Module nicht)
- Test: `node test.mjs`
- Veröffentlichen: Repo auf GitHub, Settings > Pages > Deploy from a branch > `main` / root. Kein Build nötig.
