# RØK 2.1 – Übergabe

Stand 25. Dezember 2026. Deine öffentliche App ist noch die alte Version 2.0. Diese hier geht erst nach deiner Freigabe online.

## 1. Was sich geändert hat

**Startseite**
- Begrüßung „hello, judith :)“ über dem Datum, Vorname aus dem Profil. Morgens „good morning“, abends „good evening“, ohne Namen „hello :)“.
- Beim ersten Öffnen stehen keine leeren Nullwerte mehr da.

**Bewegung**
- Weiche Seitenwechsel, gleitende Markierung in der Navigation, Fenster lassen sich überall herunterziehen und mitten in der Bewegung schließen.
- Zurück und Tabwechsel landen wieder an derselben Stelle.
- Neue Sätze öffnen sich weich, das Zahlenfeld bleibt beim Wechsel zwischen Gewicht und Wiederholungen stehen, gescrollt wird nur bei Bedarf.
- „Bewegung reduzieren“ am iPhone wird beachtet.

**Geschwindigkeit**

Ursache des harten Gefühls: Die ganze App wurde viermal pro Sekunde neu berechnet, auch wenn nichts passierte. Das ist behoben.

| Rechenzeit, simuliertes langsames Handy | vorher | jetzt |
|---|---|---|
| Analyse, ohne Berührung | 254 ms pro Sekunde | 4 ms pro Sekunde |
| Startseite, ohne Berührung | 39 ms pro Sekunde | 5 ms pro Sekunde |
| Wechsel zur Analyse | 588 ms | 185 ms |
| Satz abhaken | 211 ms | 66 ms |

**App-Updates**
- Neue Versionen laden im Hintergrund und starten beim nächsten Öffnen. Kleiner Hinweis mit „Jetzt aktualisieren“ und „Später“, nie im Training oder während einer Eingabe.
- Unter Profil → App → App-Updates stehen Version, letzte Prüfung und „Nach Updates suchen“.

**Ersteinrichtung**
- Vorher war für alle „Hybrid, Fortgeschritten, sechs Einheiten“ gewählt, und der Plan achtete nicht auf Trainingstage, Geräte, Ziel oder Erfahrung.
- Jetzt ist nichts über dich vorausgewählt, nur drei Einheiten pro Woche. Der Plan nutzt nur deine Tage und Sportarten, richtet sich nach Ziel und Erfahrung und tauscht Übungen, für die ein Gerät fehlt.
- Wer RØK schon nutzt, merkt davon nichts. Bestehende Einstellungen bleiben.

**Texte und Fehler**
- Rund 60 Texte gekürzt. Apple Health heißt klar „Dateiimport“.
- Vor dem Anmelden steht jetzt, welche Daten auf den Server gehen.
- Beim geschätzten Maximalgewicht wurde manchmal der falsche Satz als Grundlage genannt. Der Wert selbst stimmte.

## 2. Verbindungen

| Verbindung | Status |
|---|---|
| Datei importieren (GPX, FIT, TCX) | funktioniert |
| Konto und Abgleich | Server läuft, mit echtem Konto noch nicht geprüft |
| Garmin Connect | fertig gebaut, **du brauchst ein Konto in RØK und deinen Garmin-Schlüssel** |
| Strava | fertig gebaut, **es fehlen deine zwei Strava-Werte**, Strava-Abo nötig |
| Apple Health | Dateiimport funktioniert, automatischer Abgleich nur mit einer echten iPhone-App möglich |
| Training auf die Garmin-Uhr senden | nicht eingebaut, braucht eine Freigabe von Garmin |

Doppelte Einheiten aus Garmin und Strava erkennt RØK an Zeit, Dauer und Strecke. Ist es unsicher, fragt die App. Eine passende geplante Einheit wird automatisch abgehakt.

## 3. Datenschutz

- **Ohne Konto:** Alles bleibt auf dem Gerät. Im Test ging keine einzige Anfrage an fremde Adressen.
- **Mit Konto:** Trainings, Pläne, Körperwerte, Profil und Einstellungen liegen zusätzlich auf dem Server in Frankfurt. Fotos, gescannte Seiten und Strava-Daten nicht.
- Kein Tracking, keine Werbung. Geheime Schlüssel sind weder in der App noch im GitHub-Projekt. Der Schlüssel in `.env.production` ist öffentlich gedacht.

## 4. Prüfung auf KI

- Keine KI-Dienste, keine Zugänge und kein Abo nötig, weder Claude noch ChatGPT. Auch keine Hinweise darauf in Code, Texten, Bildern oder Paketen.
- Der Scanner erkennt Schrift mit zwei Programmen, die **auf dem Gerät** laufen. Das für Handschrift ist selbst ein kleines KI-Modell. Es wird einmal von huggingface.co geladen (rund 65 MB), deine Bilder gehen nicht dorthin.

## 5. Kosten

| | |
|---|---|
| GitHub Pages | 0 € |
| Supabase, Gratis-Tarif | 0 €, pausiert nach etwa 7 Tagen ohne Nutzung |
| Garmin-Schlüssel | 0 € |
| Strava | dein eigenes Strava-Abo, nur wenn du es nutzt |

## 6. Externe Abhängigkeiten

GitHub (Auslieferung), Supabase (Konto und Abgleich, freiwillig), Garmin und Strava (freiwillig), huggingface.co (nur Handschrift, einmalig). Alle verwendeten Pakete mit Lizenz stehen in `DRITTANBIETER.md`, Bilder und Schriften in `BILDNACHWEIS.md`.

## 7. Grenzen

- Bei gesperrtem Bildschirm hält das iPhone Web-Apps an. Der Pausenton kommt dann erst beim Entsperren, die Zeit stimmt trotzdem.
- Garmin und Strava werden beim Öffnen abgeglichen, nicht im Hintergrund.
- Web-Apps können am iPhone nicht vibrieren.
- Druckschrift liest der Scanner gut, auf der Testseite war eine Zahl falsch. Bei Handschrift passiert mehr, eine von zwei Testseiten hatte zwei falsche Zeilen. Unsichere Werte sind markiert, gespeichert wird erst nach deiner Kontrolle.

## 8. Getestet

- 126 automatische Prüfungen in vier Zeitzonen, samt Zeitumstellung und Jahreswechsel.
- Bedienung in Chrome und in Safaris Technik (WebKit) auf dem Computer, fünf Bildschirmgrößen.
- Update von deiner jetzigen öffentlichen Version: jeder Eintrag blieb unverändert. Dazu eine absichtlich kaputte Version, ein Update mitten im Training und ein Start ohne Internet.

**Noch am echten iPhone zu prüfen**
1. Fühlen sich die Bewegungen flüssig an? 60 oder 120 Bilder pro Sekunde kann ich hier nicht messen.
2. Fenster herunterziehen, Tastatur, Rand oben und unten.
3. Das erste Update der installierten App.
4. Handy sperren während der Pause, danach entsperren.
5. Konto anlegen, Garmin und Strava verbinden.
6. Kamera im Scanner.

## 9. Wie weit ist RØK?

**Für dich und Freunde: bereit**, sobald die Liste oben am iPhone passt.

**Für viele fremde Leute: noch nicht.** Es fehlen Impressum und Datenschutzerklärung (lass sie prüfen), eine Freigabe von Strava und Garmin für mehrere Nutzer und eine Entscheidung, ob sich jeder auf deinem Server anmelden darf.
