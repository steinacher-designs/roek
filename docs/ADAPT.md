# ADAPT

Freiwillige Erweiterung unter **Profil → Erweiterungen → RØK ADAPT**. Sie rechnet mit festen Regeln auf dem Gerät und verändert nichts ohne Bestätigung. Das Ergebnis ist eine Orientierung, keine medizinische Diagnose.

Code: `src/lib/adapt.ts` (Berechnung), `src/lib/adaptday.ts` (Übernehmen und Zurücknehmen), `src/lib/recovery.ts` (Muskeln). Tests: `tests/adapt.test.ts`, `tests/adaptserver.test.ts`.

## Bereitschaft

Jeder Wert wird mit dem Median der eigenen letzten 45 Tage verglichen, geteilt durch die eigene übliche Schwankung. Mindestens sieben frühere Werte sind nötig. 70 entspricht einem gewöhnlichen Tag.

| Wert | Gewicht | Quelle |
|---|---|---|
| Schlafdauer | 1,0 | Garmin, Apple-Export, eigene Angabe |
| HRV | 1,0 | Garmin, Apple-Export |
| Belastung der letzten drei Tage | 1,0 | Trainings und Ausdauer, ab acht Trainings in sechs Wochen |
| Befinden | 0,9 | Check-in |
| Ruhepuls, Energie | je 0,7 | Uhr, Check-in |
| Schlafqualität | 0,5 bis 0,7 | Uhr oder Check-in |
| Muskelkater | 0,5 | Check-in |
| Body Battery, Stress vom Vortag | 0,4 und 0,35 | Garmin |
| Motivation | 0,2 | Check-in |

- Ohne einen Wert von heute und ohne zweite Quelle erscheint **Noch zu wenig Daten** statt einer Zahl.
- Fehlende Werte rücken das Ergebnis näher an 70. Widersprechen sich starke Werte, geschieht das zusätzlich, die Datenlage sinkt eine Stufe und die App weist darauf hin.
- HRV und Ruhepuls, die völlig aus der eigenen Reihe fallen, gelten als Messfehler.

Die Gewichte sind Festlegungen von RØK, keine wissenschaftlich gesicherten Größen.

## Muskeln

Arbeitssätze zählen für den Hauptmuskel voll, für Nebenmuskeln zu 40 Prozent, Sätze bis zum Versagen mehr, lockere weniger. Aufwärmsätze zählen nicht. Ausdauer belastet je nach Sportart andere Muskeln, abhängig von Dauer, Puls und Höhenmetern. Die Belastung klingt je Muskel mit einer angenommenen Halbwertszeit von 20 bis 34 Stunden ab. Gemeldeter Muskelkater wirkt dort, wo er sitzt.

## Vorschläge

| Bereitschaft | Vorschlag |
|---|---|
| ab 62 | wie geplant. Ein hoher Wert erhöht nie das Gewicht |
| 48 bis 61 | ein Satz weniger ab der zweiten Übung, Ausdauer 15 % kürzer |
| 32 bis 47 | ein Satz und rund 10 % Gewicht weniger (Ziel Kraft: 5 %), Pausen 30 Sekunden länger, Intervalle werden zu lockerer Ausdauer |
| unter 32 | Ruhetag am nächsten freien Tag, sonst leichter |

- Sind die Hauptmuskeln noch beansprucht und passt eine Einheit der nächsten drei Tage besser, schlägt ADAPT den Tausch der Tage vor.
- Schmerzen sind von Muskelkater getrennt. Betroffene Übungen fallen für heute weg, Steigerungen pausieren.
- Eine leichte Woche wird vorgeschlagen, wenn mehrere Übungen stehen oder die Bereitschaft an vier der letzten sieben Tage unter 50 lag.
- Vorlagen bleiben unverändert. Entlastete Einheiten zählen nicht als Ausgangspunkt für die Progression.

## Lernen

RØK vergleicht frühere Tage mit der Kraftleistung (geschätztes Maximum gegenüber den drei Trainings davor), der eigenen Bewertung und dem erledigten Umfang. Ab fünf niedrigen und fünf gewöhnlichen Tagen je Wert verschiebt sich dessen Gewicht um höchstens 25 Prozent, ab acht Trainings das Ergebnis um höchstens fünf Punkte. Angezeigt werden Beobachtungen, keine Ursachen.

## Daten

- Ohne ausdrückliche Einwilligung wird nichts berechnet und kein Zusatzwert von Garmin angefragt.
- Bereitschaft und Vorschläge verlassen das Gerät nicht. Check-ins und Tageswerte liegen mit Konto in der Sicherung des Kontos.
- Die Verwaltung hat darauf keinen Zugriff. Externe KI-Dienste werden nicht verwendet.
- Der Widerruf löscht Check-ins, Zusatzwerte und die Liste der Anpassungen, auf Wunsch auch Schlaf, HRV und Ruhepuls.

## Verfügbarkeit der Daten

| Wert | Garmin, persönlicher Schlüssel | Garmin-Partnerprogramm | Strava |
|---|---|---|---|
| Aktivitäten, Dauer, Distanz, Höhenmeter, Puls | ja | ja | ja, höchstens sieben Tage |
| Schlafdauer, Schlafwert, HRV, Ruhepuls, Stress, Body Battery | ja, je nach Uhr | ja, je nach Uhr | nein |
| Erholungszeit, Training Readiness | nein | nein | nein |
| Abgleich bei geschlossener App | nein, nur Abruf | ja, Garmin schickt neue Daten | Meldung per Webhook, Abruf beim Öffnen |

## Freigaben

**Garmin:** Die Anmeldung ohne Schlüssel und der Empfang im Hintergrund brauchen das Garmin Connect Developer Program, Stufe Starter. Es richtet sich an Unternehmen und ist seit 21. Oktober 2026 wieder offen. Benötigt werden Activity API und Health API, eine öffentliche Datenschutzerklärung und die Werte aus [ZUGANGSDATEN.md](ZUGANGSDATEN.md). Der persönliche Schlüssel ist nur für private, nicht gewerbliche Nutzung erlaubt.

**Strava:** Die API Policy vom 1. Juni 2026 untersagt in Abschnitt 5.4, Strava-Daten mit anderen Kundendaten zusammenzuführen, und begrenzt die Speicherung auf sieben Tage. ADAPT lässt Strava deshalb aus. Erlaubt Strava die Nutzung schriftlich, schaltet die Verwaltung sie unter **Funktionen → Strava in ADAPT** frei. Danach entscheidet jede Person selbst. Einheiten, die auch über Garmin kommen, zählen ohnehin und nur einmal.

## Erinnerung

Die Erinnerung an den Check-in verschickt der Server alle fünf Minuten nach Fälligkeit (`pg_cron`, `pg_net`, beides im kostenlosen Tarif). Gespeichert sind nur Uhrzeit und Zeitzone.
