# RØK

Ein Produkt von **STEINACHER DESIGNS**.

Trainingsbuch für Kraft und Ausdauer. Läuft im Browser und als App auf dem Home-Bildschirm, offline und ohne Konto.

## Ausprobieren

Node 22 installieren, dann im Projektordner:

```bash
npm install
npm run dev
```

`dist/` enthält eine fertig gebaute Fassung. Sie braucht einen Webserver, zum Beispiel `npx serve dist`. Ein Doppelklick auf `index.html` genügt nicht.

## Auf GitHub Pages veröffentlichen

1. Auf GitHub ein leeres Repository `roek` anlegen. Öffentlich ist kostenlos.
2. Mit [GitHub Desktop](https://desktop.github.com) oder im Terminal hochladen:
   ```bash
   git init -b main
   git add .
   git commit -m "RØK"
   git remote add origin https://github.com/DEIN-NAME/roek.git
   git push -u origin main
   ```
3. Unter **Actions** warten, bis der Ablauf grün ist.
4. **Settings → Pages**: Source **Deploy from a branch**, Branch **gh-pages**, **Save**. Kurz danach steht die App unter `https://DEIN-NAME.github.io/roek/` und die Demo mit Beispieldaten unter `https://DEIN-NAME.github.io/roek/demo/`. Beide speichern getrennt.

Die Pfade sind relativ, der Name des Repositorys ist frei wählbar. Jeder weitere Push testet, baut und veröffentlicht neu. In der App erscheint dann „Eine neue Version ist da“.

### Auf das iPhone
Adresse in Safari öffnen, **Teilen → Zum Home-Bildschirm**. Danach immer über das Symbol starten: Browser und installierte App haben getrennte Speicher.

### Auf Android
In Chrome öffnen, Menü **App installieren**.

## Verbindungen einrichten
Supabase, Garmin, Strava: **[docs/ZUGANGSDATEN.md](docs/ZUGANGSDATEN.md)**, ohne Terminal über **Actions → Backend einrichten**. Apple Health: **[docs/APPLE-HEALTH.md](docs/APPLE-HEALTH.md)**

## Grenzen, die das System setzt
- **iOS hält Web-Apps im Hintergrund an.** Bei gesperrtem Bildschirm kommt der Pausenhinweis erst beim Entsperren. Der Countdown stimmt immer, weil er aus dem Endzeitpunkt gerechnet wird. „Bildschirm anlassen“ ist deshalb voreingestellt.
- **iOS erlaubt Web-Apps keine Vibration.** Auf Android funktioniert sie.
- **Trainingserinnerungen** kommen nur, solange RØK läuft. Zuverlässig ist der Kalenderexport unter **Plan → In den Kalender übernehmen**.
- **Browserdaten können verloren gehen**, etwa beim Löschen der Website-Daten. Sichere regelmäßig unter **Profil → Sichern, Export und Löschen** oder melde dich für den Abgleich an.

## Updates

- Jede Veröffentlichung über GitHub bekommt von selbst eine eigene Nummer: `2.1` aus `package.json`, dahinter die laufende Nummer des Builds. Für einen größeren Schritt nur `version` in `package.json` ändern.
- RØK sucht beim Öffnen und nach mindestens 30 Minuten Pause nach einer neuen Version, lädt sie im Hintergrund und übernimmt sie beim nächsten Start. Während eines Trainings passiert nichts.
- Jede Version hat einen eigenen Cache. Er wird erst aktiv, wenn alle Dateien vollständig geladen sind. Schlägt das fehl, läuft die bisherige Version weiter.
- App-Dateien liegen im Cache, Trainingsdaten in IndexedDB. Ein Update berührt nur den Cache. Die Logik steht in `src/lib/update.ts`.

## Tests

```bash
npm test
```
Berechnungen, Datenhaltung, Importe und Synchronisierung. Die Datenbankregeln laufen dabei gegen eine echte, eingebettete Postgres.

```bash
deno test --no-check --allow-env --allow-net --allow-read --allow-import supabase/tests
```
Backend-Funktionen gegen nachgebildete Antworten von Garmin und Strava.

## Aufbau

| Ordner | Inhalt |
|---|---|
| `src/lib` | Logik ohne Oberfläche: `calc` Berechnungen, `active` laufendes Training, `stats` Auswertung, `plan`, `awards`, `notation` Schreibweisen im Trainingsbuch, `importers` FIT/GPX/TCX, `cloud` Abgleich, `scan` Bildkorrektur und Erkennung |
| `src/ui` | Designsystem und Bausteine |
| `src/screens` | Ansichten |
| `src/data` | 186 Übungen, Vorlagen, Voreinstellungen |
| `supabase` | Datenbank mit Zeilenschutz und vier Backend-Funktionen |
| `scripts` | App-Icons, Startbilder, lokale Texterkennung |

### Datenbank erweitern
- Lokal: in `src/lib/db.ts` eine neue `version(n)` anhängen, `SCHEMA` erhöhen und in `src/lib/backup.ts` unter `MIGRATIONS` die Umstellung alter Sicherungen ergänzen.
- Absolvierte Trainings sind Momentaufnahmen. Sie verweisen auf Übungen, tragen aber Namen, Muskelgruppen, Prozentwert und Bezugsgewicht selbst. Änderungen an Vorlagen oder Maximalgewichten verändern sie nie.
- Rekorde und Statistiken werden immer aus der Historie berechnet, nicht gespeichert.
