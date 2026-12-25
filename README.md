# Schätzflug

Schätzspiel für die ganze Familie: Eine Frage, alle tippen eine Zahl auf dem eigenen Handy, und die Flugzeuge fliegen auf dem großen Bildschirm zu ihrem Tipp. Wer am nächsten dran ist, steigt am höchsten.

**Spielen:** https://daviddyballa-ui.github.io/schaetzflug/host.html auf dem Fernseher oder Laptop öffnen. Alle anderen scannen den QR-Code oder geben die PIN ein.

**Flug des Tages:** Der große Knopf auf der Startseite. Sieben Fragen, für alle auf der Welt dieselben, neu um Mitternacht UTC. Den Namen für die Rangliste gibt man erst danach ein. Das Ergebnis lässt sich ohne Lösungen teilen.

**Andere Fragen:** Sieben zufällige Fragen, danach ein Link, über den Freunde dieselben Fragen für sich fliegen.

Das Vorschaubild für geteilte Links zeichnet `node tools/vorschau.mjs`.

**Sprachen:** Deutsch, Englisch, Spanisch, Französisch, Italienisch, Portugiesisch (`public/lang/`).

## Aufbau

- `public/` ist die fertige Seite, ohne Build-Schritt. `host.*` ist der große Bildschirm, `index.html` und `play.*` sind die Handys.
- `supabase/` enthält die Spiellogik als Postgres-Funktion. Die Antwort verlässt die Datenbank erst bei der Auflösung.
- `questions.js` enthält die Fragen. Nach Änderungen `npm run seed` ausführen und `supabase/02_questions.sql` in die Datenbank einspielen.

## Lokal

```bash
npm install
npm start        # Spiel mit Datenbank im Arbeitsspeicher
npm test         # Spielregeln prüfen
npm run deploy   # public/ auf GitHub Pages veröffentlichen
```

Schrift: B612 (SIL Open Font License, siehe `public/fonts/LICENSE.txt`).
