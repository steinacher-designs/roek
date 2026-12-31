# RØK Band

Eigene Software für das Fitnessarmband F07 und die freiwillige Verbindung mit RØK. Zum Einschalten in RØK wird einmal der PIN von der Verpackung verlangt, die Demo ist frei. Stand: 30. Dezember 2026, Bandsoftware 0.2.0.

**Noch auf keinem echten Armband gelaufen.** Geprüft ist alles am Computer, siehe unten.

| Ordner | Inhalt |
|---|---|
| `simulator/roek-band-simulator.html` | Interaktiver Simulator. Doppelklick genügt, kein Internet nötig. |
| `installer/roek-band-einrichten.html` | Seite zum Prüfen, Sichern und Aufspielen. In Chrome oder Edge am Computer öffnen. |
| `docs/ANLEITUNG.html` | Schritt für Schritt für die Lieferung, mit Checkliste. **Hier anfangen.** |
| `docs/MACHBARKEIT.md` | Was belegt ist, was angenommen wird, was erst das Gerät zeigt. Mit Quellen. |
| `docs/ARCHITEKTUR.md` | Aufbau, Speicherplan, Übertragung |
| `docs/IPHONE-UND-KOSTEN.md` | Bluetooth am iPhone, Wege und Kosten |
| `firmware/` | Software fürs Armband (Quelltext und fertige Fassung in `build/`) |
| `link/` | Verbindung zwischen Handy und Armband |
| `tests/` | Prüfungen |

In RØK liegt die Erweiterung unter `src/band/`. Sie ist standardmäßig aus. Die Hauptseite zeigt die Tageswerte, Details öffnen sich als Bottom Sheet. Den Simulator gibt es unter Profil, Über RØK.

## Bauen
`npm ci`, dann `npm run band`. Erzeugt Firmware, Simulator und Einrichtungsseite aus demselben Quelltext.

## Was geprüft ist

| Prüfung | Ergebnis |
|---|---|
| Bilder des Simulators gegen echtes Espruino 2v05 und 2v10 am PC | 36 Ansichten, jeder Bildpunkt gleich |
| Fertige Firmware mit Arbeitsspeicher und Speicherplan des F07, Bauteile nachgestellt | Kopplung, Training, Tageswerte, 30 Trainings am Stück, Update richtig und fehlerhaft |
| Jeder verwendete Befehl gegen die Espruino-Datei fürs F07 | Alle vorhanden, für zwei fehlende gibt es Ersatz |
| Einrichten gegen Espruino am PC | Falsches Gerät, falsche Fassung, verlorene Zeichen, Abbruch, Entfernen |
| Erweiterung in RØK mit nachgestellter Funkstrecke | Koppeln, Training, Verbindungsabbruch, Nachmelden, Zuordnen, Löschen |
| Simulator und Erweiterung in Chromium und WebKit | Ohne Fehler |

Nicht prüfbar ohne Armband: Display, Sensoren, Vibration, Akkulaufzeit, echtes Bluetooth, Aufspielen über DFU.

Aufrufe stehen im Kopf der Dateien in `tests/`. Das dafür nötige Espruino für den PC entsteht aus github.com/espruino/Espruino (Stände 8c233beed und 919e3bcd) mit den Änderungen in `tools/espruino-pc/` und `make`.
