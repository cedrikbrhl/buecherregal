# Bücherregal – Web-App

Die Web-App zum Bücherregal auf dem Mac. Sie läuft auf GitHub Pages und sieht aus wie die Xcode-App fürs iPhone.

**Hier liegen keine Bücher.** Die Daten liegen im privaten Repository `buecherregal-daten`. Die App liest sie mit einem Schlüssel, der nur auf dem Gerät gespeichert ist.

## Wie der Abgleich funktioniert

- Nur die Mac-App schreibt den Stand (`stand.json`) und die Cover.
- Die Web-App hängt ihre Änderungen an `aenderungen.json` an. Das sind Bewertungen, Jahr, Status, Notiz, Vorschläge und neue Bücher.
- Die Mac-App übernimmt jede Änderung genau einmal. Danach schreibt sie den neuen Stand und räumt die Warteschlange auf.
- Bis dahin zeigt die Web-App den Stand plus die offenen Änderungen.

## Dateien

- `site/logic.js`: Sortierung, Startseite und Änderungen anwenden. Das ist dieselbe Logik wie in der Mac-App.
- `site/sync.js`: Lesen und Anhängen über die GitHub-API.
- `site/suche.js`: Bücher über Open Library suchen. Der Mac ergänzt später die Angaben aus der DNB.
- `site/app.js`, `site/app.css`, `site/index.html`: die Oberfläche.

## Prüfen

```bash
npm test
```

Lokal mit Testdaten: Lege einen Ordner `demo/` mit `stand.json` und `cover/` neben die Seite und öffne `?demo=1`. Der Ordner kommt nie ins Repository.
