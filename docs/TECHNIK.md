# Technische Dokumentation

RØK ist eine Web-App ohne eigenen Anwendungsserver. Sie speichert lokal in IndexedDB und arbeitet offline. Ein Konto mit Abgleich über Supabase ist freiwillig.

| Schicht | Technik |
|---|---|
| Oberfläche | React 19, TypeScript, Tailwind CSS 4, Vite |
| Speicher | IndexedDB über Dexie |
| Offline und Updates | Service Worker mit Workbox, ein Cache je Version |
| Konto, Abgleich, gemeinsame Funktionen | Supabase: Postgres mit Zeilenschutz, Auth, Storage, Edge Functions |
| Texterkennung | Tesseract für Druckschrift, TrOCR über ONNX Runtime für Handschrift, beides auf dem Gerät |
| Auslieferung | GitHub Pages |

## Daten

- Gewichte werden immer in Kilogramm mit voller Genauigkeit gespeichert, auch bei Eingabe in Pfund. Die Einheit gilt je Übung und zusätzlich je Trainingsort.
- Absolvierte Trainings sind Momentaufnahmen. Änderungen an Vorlagen, Übungen oder Maximalgewichten verändern sie nicht.
- Rekorde, Volumen und Rückblicke werden aus der Historie berechnet und nicht gespeichert.
- Die erste Anmeldung führt lokale und gespeicherte Daten Feld für Feld zusammen. Der Stand davor bleibt als Sicherung auf dem Gerät.

## Speicherorte

| Inhalt | Gerät | Server (Frankfurt), nur mit Konto |
|---|---|---|
| Trainings, Pläne, Körperwerte, Profil, Einstellungen | ja | ja |
| Fortschrittsfotos | ja, nicht in der Sicherungsdatei | nein |
| Check-in, Schlafwert, Stress, Body Battery (ADAPT) | nach Einwilligung | nach Einwilligung, in der Sicherung des Kontos |
| Bereitschaft, Vorschläge, Liste der Anpassungen (ADAPT) | ja | nein |
| Tagebuch, eigene Lebensmittel, Rezepte, Pläne, Vorrat, Einkaufsliste (FUEL) | ja | in der Sicherung des Kontos |
| Schritte, Schlaf, Ruhepuls, HRV, Puls im Training und Tagebuch (RØK Band) | nach Einwilligung | nach Einwilligung, in der Sicherung des Kontos |
| Pulsverlauf je Stunde, Schlüssel und Einstellungen des Armbands (RØK Band) | ja | nein |
| Geburtsjahr, Geschlecht, Verbrauch je Training (Kalorien) | ja | in der Sicherung des Kontos |
| Erholung, Belastung, Schlafwertung (RØK Band) | werden berechnet, nicht gespeichert | nein |
| Programme, Cover, Sammlungen, Verlauf (STUDIO) | ja | in der Sicherung des Kontos |
| Techniken, Kategorien, Systeme, Videolinks (COMBAT) | ja | in der Sicherung des Kontos |
| Vorschaubilder zu Videolinks (COMBAT) | ja | nein |
| Studio-Profil, Veröffentlichungen, gemeinsame Sammlungen, Aktivität | Anzeige des letzten Stands | nur mit eingeschalteter Gemeinschaft |
| Hintergrundbild, gescannte Seiten | ja | nein |
| Profilfoto | ja | nur nach Freigabe |
| Aktivitäten von Strava | höchstens sieben Tage | nein |
| DUO, BATTLE, FOR YOU | Anzeige des letzten Stands | ja |
| Feedback mit Bild | nein | ja, auch ohne Konto, höchstens zwei Jahre |
| Nutzungsstatistik und Fehlerberichte | nur nach Zustimmung | nur nach Zustimmung |

RØK enthält keine Werbung und keine Dienste zur Verfolgung. Nutzungsstatistik und Fehlerberichte sind freiwillig und anfangs aus, siehe [Verwaltung](VERWALTUNG.md). Geheime Schlüssel liegen ausschließlich in den Umgebungswerten der Edge Functions. Die Werte in `.env.production` sind öffentlich.

## Kontakt zum Server ohne Konto

Beim Öffnen ruft die App einmal Freischaltungen, Nachrichten und veröffentlichte Inhalte ab und überträgt dabei ihre Version. Abschalten: **Profil → Datenschutz & Datenverwaltung → Neuigkeiten abrufen**. Ohne Internet gilt der letzte bekannte Stand, aufzeichnen lässt sich immer.

## Texterkennung

- **Druckschrift:** Tesseract mit deutschen Sprachdaten, vollständig in der App enthalten.
- **Handschrift:** Das Modell `trocr-small-handwritten` (rund 65 MB) wird bei der ersten Nutzung von huggingface.co geladen und im Browser gespeichert. Die Berechnung läuft in einem Web Worker (`src/lib/scan/trocr.worker.ts`). Bilder verlassen das Gerät nicht.
- Unsichere Werte sind markiert. Gespeichert wird erst nach der Kontrolle.

## Verbrauch und Tageswerte

- `src/lib/energy.ts`: Kalorienverbrauch aus veröffentlichten Formeln. Grundumsatz nach Mifflin und St Jeor, Krafttraining mit 3,5 bis 6 MET nach dem Compendium 2024, Laufen und Gehen nach Strecke, Alltag aus Schritten oder eigener Angabe.
- `src/lib/sources.ts`: Je Tag und Messgröße gilt ein Wert. Reihenfolge: eigene Korrektur, Garmin, Apple Health, RØK Band. Die übrigen bleiben als Vergleich in `all`.
- `src/lib/vital.ts`: Belastung (0 bis 20), Schlafbedarf und Schlafwertung, übliche Bereiche, Zusammenhänge im Tagebuch. Die Erholung kommt immer aus `src/lib/adapt.ts`, damit RØK Band und ADAPT dieselbe Zahl zeigen.
- Fehlende Messwerte bleiben leer und zählen nie als null.

## Verbindungen

| Verbindung | Funktion |
|---|---|
| Datei | GPX, FIT, TCX, auch als ZIP oder GZ |
| Garmin Connect | Aktivitäten, Schlaf, HRV, Ruhepuls, Schritte über den persönlichen Schlüssel |
| Strava | Aktivitäten lesen, Krafttrainings auf Wunsch senden. Setzt eine eigene Strava-Anwendung voraus |
| Apple Health | Dateiimport, siehe [APPLE-HEALTH.md](APPLE-HEALTH.md) |

Doppelte Einheiten erkennt RØK an Zeit, Dauer und Strecke. Ist die Zuordnung unsicher, fragt die App nach. Einrichtung: [ZUGANGSDATEN.md](ZUGANGSDATEN.md).

## Erweiterungen

DUO, BATTLE, FOR YOU und Fortschrittsfotos sind freiwillig und anfangs ausgeschaltet (**Profil → Erweiterungen**).

### DUO
Zwei Personen verbinden sich über einen Code, einen Link oder einen QR-Code. Beide Seiten müssen zustimmen. Freigaben für Trainingsanzahl, bewegtes Gewicht, Rekorde und Live-Gewichte sind einzeln schaltbar und anfangs aus. Körpergewicht, Fotos und Gesundheitswerte werden nicht geteilt.

### BATTLE
Jede Kategorie ergibt 0 bis 100 Punkte, gewertet wird der Durchschnitt. Verglichen wird jede Person mit ihren eigenen Ausgangswerten, die beim Start festgehalten werden. Mehr Einheiten als im eigenen Plan bringen keinen Vorteil, Ruhetage keinen Nachteil. Nach der Annahme sind die Regeln nicht mehr änderbar.

### FOR YOU
Der Server prüft die Freischaltbedingung und gibt Inhalt und Dateien erst danach heraus. Überraschungen werden vorher nicht angezeigt. Grundlage sind die von der jeweiligen Person eingetragenen Trainings. Ein Video darf 30 MB groß sein, je Konto stehen 200 MB bereit.

### FUEL
Ernährungstagebuch, Rezepte und Essensplanung, vollständig auf dem Gerät berechnet. Aufbau, Regeln und Quellen: [FUEL.md](FUEL.md).

### STUDIO
Programme, Cover-Designer, Sammlungen und eine freiwillige Gemeinschaft. Aufbau, Regeln und Rechte: [STUDIO.md](STUDIO.md).

### COMBAT
Technikbuch für Kampfsport mit Kategorien, Videolinks und Systemen. Aufbau und Regeln: [COMBAT.md](COMBAT.md).

### ADAPT
Schätzt aus Belastung, Schlaf, Erholung und eigenen Angaben eine Trainingsbereitschaft von 0 bis 100 und schlägt Anpassungen vor. Beschreibung der Regeln, Datenquellen und Freigaben: [ADAPT.md](ADAPT.md).

### Versionen und „Was ist neu?“
`src/releases.ts` enthält alle Versionen mit Datum, Neuerungen, Verbesserungen und Fehlerbehebungen. Daraus entstehen das Blatt nach einem Update (`src/ui/news.tsx`) und der Verlauf unter Profil, Über RØK. `src/lib/news.ts` merkt sich, welche Version schon vorgestellt und welche gelesen wurde, auf dem Gerät und als Kopie in den Einstellungen für weitere Geräte mit demselben Konto.

Das Blatt erscheint je Version einmal beim Öffnen. Während der Ersteinrichtung, eines Trainings, einer Eingabe oder wenn schon etwas anderes offen ist, wartet es bis zum nächsten Öffnen. Mehrere verpasste Versionen werden zusammengefasst. Neuinstallationen und die Demo zeigen es nicht. Jede neue Version braucht eine neue Nummer in `package.json` und oben in `src/releases.ts` einen Eintrag mit derselben Nummer.

## Bekannte Grenzen

- iOS hält Web-Apps bei gesperrtem Bildschirm an. Der Pausenton folgt beim Entsperren, die Zeit stimmt.
- Garmin (persönlicher Schlüssel) und Strava werden beim Öffnen abgeglichen. Im Hintergrund liefert nur das Garmin-Partnerprogramm.
- Nachrichten aus FOR YOU öffnen sich, sobald die App geöffnet ist und abgleicht.
- Links öffnen auf dem iPhone Safari statt der installierten App. Dort den Code eingeben oder den Link einfügen.
- Geplante Trainings lassen sich nicht an Garmin-Uhren senden. Dafür ist eine Freigabe von Garmin nötig.
- Bestätigungs- und Passwortmails an beliebige Adressen setzen einen eigenen Mailversand (SMTP) voraus.
- Für den Betrieb mit fremden Nutzern sind Impressum und Datenschutzerklärung sowie Freigaben von Garmin und Strava erforderlich.

## Einwilligungen

`src/lib/consent.ts` ist die einzige Stelle, die entscheidet, ob eine freiwillige Verarbeitung stattfinden darf (`may`). Ohne gültiges Ja gilt Nein.

- Jede Entscheidung ist ein eigener Eintrag mit Kennung, Zeitpunkt, Fassung der Datenschutzerklärung (`POLICY`) und Kategorien samt Nummer (`VERSION`). Einträge werden nie geändert.
- **Neuer Zweck:** Nummer der Kategorie in `VERSION` erhöhen, `POLICY` und [DATENSCHUTZERKLAERUNG.md](DATENSCHUTZERKLAERUNG.md) anpassen, dazu `src/data/consents.ts`. Die Kategorie ruht dann, und beim nächsten Start wird nur nach ihr gefragt.
- Frühere Antworten zur Statistik und die Einwilligung in ADAPT werden beim ersten Start übernommen.
- Ohne Konto bleibt die Liste auf dem Gerät. Mit Konto gleicht `consent_sync` sie ab, es gilt die jüngste Entscheidung. Auf dem Server liegt sie in `adm.consents` und verschwindet mit dem Konto.
- Ein Ja schaltet keine Erweiterung ein. Ein Nein beendet ADAPT oder die Vorschläge nach dem Training und verwirft wartende Ereignisse.
- Vor Inbetriebnahme von `garmin-partner` muss die Funktion Gesundheitswerte ohne Einwilligung verwerfen, weil Garmin dort von selbst sendet.

