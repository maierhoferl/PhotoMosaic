# Fotomosaik

Baut aus einem Hauptbild und beliebig vielen Fotos ein druckfähiges Mosaik. Alles läuft im Browser, kein Bild verlässt das Gerät.

- Kacheln einheitlich oder gemischt mit größeren Blöcken (2 × 2, 3 × 3, 4 × 4), Flächenanteil einstellbar, einzelne Blöcke per Klick in die Vorschau setzbar
- Fotos einzeln oder als ZIP (z. B. Export aus Google Fotos oder iCloud), Anleitung in der App
- Fotozahl ohne festes Limit, Grenze ist der Arbeitsspeicher
- Lokal starten: `python3 -m http.server`, dann http://localhost:8000 öffnen (per Doppelklick auf `index.html` laden die Module nicht)
- Test: `node test.mjs`
- Veröffentlichen: Repo auf GitHub, Settings > Pages > Deploy from a branch > `main` / root. Kein Build nötig.
