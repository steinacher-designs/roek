# RØK

Ein Produkt von **STEINACHER DESIGNS**.

Trainingsbuch für Kraft und Ausdauer. Läuft im Browser und als App auf dem Home-Bildschirm, offline und ohne Konto.

- App: <https://steinacher-designs.github.io/roek/>
- Demo mit Beispieldaten: <https://steinacher-designs.github.io/roek/demo/>
- Verwaltung: <https://steinacher-designs.github.io/roek/admin/>, nur mit freigegebenem Konto

## Entwicklung

Voraussetzung ist Node 22.

```bash
npm install
npm run dev
```

`npm run build:pages` erzeugt App, Demo und Verwaltung in `dist/`. Die Verwaltung startet lokal mit `npm run dev:admin`. Der Ordner braucht einen Webserver, zum Beispiel `npx serve dist`.

## Veröffentlichung

Jeder Push auf `main` testet, baut und veröffentlicht über GitHub Actions in den Zweig `gh-pages`. Unter **Settings → Pages** ist dafür **Deploy from a branch** mit diesem Zweig eingestellt. Alle Pfade sind relativ, App und Demo speichern getrennt.

## Installation

### Auf das iPhone
Adresse in Safari öffnen, **Teilen → Zum Home-Bildschirm**. Danach immer über das Symbol starten: Browser und installierte App haben getrennte Speicher.

### Auf Android
In Chrome öffnen, Menü **App installieren**.

## Dokumentation
- [Technische Dokumentation](docs/TECHNIK.md)
- [ADAPT: Regeln, Daten und Freigaben](docs/ADAPT.md)
- [FUEL: Ernährung, Rezepte und Planung](docs/FUEL.md)
- [STUDIO: Programme, Cover und Sammlungen](docs/STUDIO.md)
- [COMBAT: Technikbuch für Kampfsport](docs/COMBAT.md)
- [Verwaltung, Statistik und Rollen](docs/VERWALTUNG.md)
- [Zugangsdaten für Supabase, Garmin und Strava](docs/ZUGANGSDATEN.md)
- [Apple Health](docs/APPLE-HEALTH.md)
- [Verwendete Software](docs/DRITTANBIETER.md)
- [Bildnachweis](docs/BILDNACHWEIS.md)

## Systembedingte Grenzen
- **iOS hält Web-Apps im Hintergrund an.** Bei gesperrtem Bildschirm kommt der Pausenhinweis erst beim Entsperren. Der Countdown stimmt immer, weil er aus dem Endzeitpunkt gerechnet wird. „Bildschirm anlassen“ ist deshalb voreingestellt.
- **iOS erlaubt Web-Apps keine Vibration.** Auf Android funktioniert sie.
- **Trainingserinnerungen** kommen nur, solange RØK läuft. Zuverlässig ist der Kalenderexport unter **Plan → In den Kalender übernehmen**.
- **Browserdaten können verloren gehen**, etwa beim Löschen der Website-Daten. Schutz bieten eine Sicherung unter **Profil → Sichern, Export und Löschen** oder der Abgleich mit einem Konto.

## Updates

- Jede Veröffentlichung braucht eine neue Nummer in `package.json` und einen Eintrag dazu in `src/releases.ts`. Fehlt eines davon, bricht die Veröffentlichung ab.
- Nach einem Update zeigt RØK einmal „Was ist neu?“. Alle Versionen stehen unter **Profil → Über RØK → Was ist neu?**.
- RØK sucht beim Öffnen und nach mindestens 30 Minuten Pause nach einer neuen Version, lädt sie im Hintergrund und übernimmt sie beim nächsten Start. Während eines Trainings wird nicht aktualisiert.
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
| `admin` | Verwaltung als eigene Anwendung mit eigenem Build |
| `supabase` | Datenbank mit Zeilenschutz und Edge Functions |
| `scripts` | App-Icons, Startbilder, Profilbilder, Texterkennung, Zusammenbau der Demo |

### Datenbank erweitern
- Lokal: in `src/lib/db.ts` eine neue `version(n)` anhängen, `SCHEMA` erhöhen und in `src/lib/backup.ts` unter `MIGRATIONS` die Umstellung alter Sicherungen ergänzen.
- Absolvierte Trainings sind Momentaufnahmen. Sie verweisen auf Übungen, tragen aber Namen, Muskelgruppen, Prozentwert und Bezugsgewicht selbst. Änderungen an Vorlagen oder Maximalgewichten verändern sie nie.
- Rekorde und Statistiken werden immer aus der Historie berechnet, nicht gespeichert.
