# RØK 2.3: DUO, BATTLE und FOR YOU.

Stand: 25. Dezember 2026. Frühere Fassungen stehen darunter.

## Was neu ist
| Punkt | Umsetzung |
|---|---|
| Erweiterungen | Profil → Erweiterungen. Alles ist am Anfang aus. Ausgeschaltet sieht RØK aus wie vorher |
| RØK DUO | Einladung per Code, QR-Code oder Link, beide bestätigen. Gemeinsames Training live mit eigenen Gewichten, auf Wunsch abwechselnd. Gemeinsame Ziele, Rückblick für Monat und Jahr |
| RØK BATTLE | auch ohne Duo. 7, 14, 30 oder eigene Tage, fünf Kategorien, Einsatz ohne Geld, Ergebnis, Revanche, Archiv |
| FOR YOU. | Text, Foto, Sprache, Video, Gutschein. Als Überraschung oder versiegelt, Bedingung kann verborgen bleiben |
| Fortschrittsfotos | freiwillig, unter Erweiterungen. Nur auf dem Gerät |
| Leichte Woche | Vorschlag auf der Startseite, wenn mehrere Übungen nach vier durchgehenden Wochen stehen |
| Vorlage teilen | als Link, ohne Gewichte und Notizen. Einfügen unter Training → Geteilte Vorlage einfügen |

## Faire Wertung im BATTLE
Jede Kategorie ergibt 0 bis 100 Punkte, am Ende zählt der Schnitt. Verglichen wird jede Person mit sich selbst. Mehr Einheiten als im eigenen Plan bringen nichts, Ruhetage kosten nichts. Die Ausgangswerte werden beim Start eingefroren, die Regeln sind danach nicht mehr änderbar.

## Sicherheit
- Der Server prüft die Bedingungen. Vorher schickt er weder Inhalt noch Datei an die Empfängerin, eine Überraschung erwähnt er gar nicht.
- Freigaben für Anzahl, Gewicht, Rekorde und Live-Gewichte sind einzeln schaltbar und am Anfang aus. Körpergewicht, Fortschrittsfotos und Gesundheitswerte werden nie geteilt.
- Trennen, Blockieren und „Alles Gemeinsame löschen“ sind jederzeit möglich.
- Der Server vertraut den Trainings, die eine Person einträgt. Wer absichtlich falsche Gewichte einträgt, schaltet damit auch Nachrichten frei.

## Geprüft
- 158 automatische Tests, 8 Tests der Serverfunktionen.
- Zwei getrennte Geräte in Chromium und WebKit mit nachgebautem Server: Verbinden, Live-Training samt Netzausfall, Nachrichten, Battle bis zum Ergebnis, Gutschein, Revanche, Trennen.
- **Auf dem echten Server** mit drei Testkonten (zwei Personen und eine fremde): Verbinden, Zugriffsrechte, versiegelter Text und Foto vorher gesperrt und nachher lesbar, Live-Stand, Ziel, laufendes Battle, Blockieren, Löschen. Danach alles entfernt.

## Nicht geprüft
- Echte iPhones, dort besonders Kamera, Mikrofon, Video und Hinweise auf dem Sperrbildschirm.
- Hinweise auf einem echten Gerät. Der Versand läuft, angekommen ist noch keiner.
- Das Ende eines Battles auf dem echten Server, weil dafür echte Tage vergehen müssen. Mit nachgebautem Server ist es geprüft.

## Grenzen
- Nachrichten gehen auf, wenn die App geöffnet ist und abgleicht, auch bei einem Datum.
- Ein Video darf 30 MB haben, jede Person hat 200 MB, der Gratis-Tarif insgesamt 1 GB.
- Fortschrittsfotos stehen nicht in der Sicherung.
- Links öffnen am iPhone Safari und nicht die installierte App. Dort deshalb den Code eintippen oder den Link einfügen.

---

# RØK 2.2: Funktionen und Fehlerbehebungen

Stand: 25. Dezember 2026. Die Fassung davor steht darunter.

## Ursachen
- **Suche und Anmeldung nahmen keine Eingaben an.** In Version 2.0 zeichnete sich die Oberfläche viermal pro Sekunde neu, und jedes offene Fenster holte sich dabei den Fokus zurück. Jeder Buchstabe ging verloren. Seit 2.1 behoben, jetzt in Chromium und WebKit mit echtem Tippen geprüft.
- **Registrierung wäre für fast alle Adressen gescheitert,** weil der kostenlose Maildienst nur ans eigene Team zustellt.
- **Daten wären in Gefahr gewesen:** Ein neues Gerät hätte beim ersten Abgleich mit seinen Standardvorgaben eigene Vorlagen, Übungen und Einstellungen im Konto überschrieben. Aufgefallen ist das vor dem ersten Konto, es war niemand betroffen.
- **Zahlenfeld verschluckte Ziffern:** Liegen zwei Finger zugleich auf den Tasten, meldet der Browser keinen Klick. Aus 123456 wurde 0. Dazu zeichnete jede Ziffer das ganze Training neu und speicherte sofort.
- **Eckiger Rahmen im Suchfeld:** Eine allgemeine Fokusregel galt auch für Textfelder nach Berührung.

## Was neu ist
| Punkt | Umsetzung |
|---|---|
| 01 Einheit je Übung | „kg“ in der Satztabelle antippen. Gilt dauerhaft für die Übung und zusätzlich je Trainingsort, auch in den Einstellungen der Übung. Gespeichert wird immer in kg mit voller Genauigkeit |
| 02 Eigene Aufwärmübungen | im Auswahlfenster, für Warm-up, Mobility und Cool-down |
| 03 Suche | eine gemeinsame Suche für Bibliothek, Hinzufügen, Ersetzen, Aufwärmen und Trainingsbuch. Vorlagen und Plan haben kein Suchfeld |
| 04, 05 Konto | Registrierung, Anmeldung, Passwort vergessen, danach automatisch weiter zu Strava oder Garmin |
| 06 Datenschutz | erste Anmeldung ergänzt Feld für Feld, vorher automatische Sicherung auf dem Gerät |
| 08 Bediengefühl | Rechenzeit je Ziffer im gebremsten Test von 64 auf 14 ms, Feldwechsel von 88 auf 12 ms |
| 09 Profilbilder | 37 Motive, Monogramm, eigenes Foto mit Zuschnitt |
| 10 Rahmen | Felder hellen beim Antippen auf, Rahmen nur bei Tastaturbedienung |
| 11 Startanimation | nur beim Kaltstart, abschaltbar unter Darstellung |

## Geprüft
- 136 automatische Tests, 7 Tests der Serverfunktionen.
- Alle Abläufe in Chromium und WebKit mit nachgebautem Server.
- Auf dem echten Server mit zwei Testkonten: Registrieren, Anmelden, falsches Passwort, Angemeldet bleiben, Sichern, Lesen, keine Einsicht in fremde Daten, Löschen. Danach entfernt.

## Nicht geprüft
- Ein echtes iPhone. Besonders die Bildschirmtastatur über Auswahlfenstern, die Kamera und das Bediengefühl bitte dort ansehen.
- Echte Verbindungen zu Strava und Garmin. Strava ist noch nicht eingerichtet, siehe [ZUGANGSDATEN.md](ZUGANGSDATEN.md).
- Die Mail „Passwort vergessen“. Dafür fehlt noch die Site URL im Supabase-Dashboard.

## Aufräumen
Die Funktion `selbsttest` auf dem Server ist stillgelegt und kann im Dashboard unter Edge Functions gelöscht werden.

---

# RØK 2.1 – Übergabe

Stand 25. Dezember 2026. Version 2.1 ist online.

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
