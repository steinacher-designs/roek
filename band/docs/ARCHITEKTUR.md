# Architektur

```
Armband                       Handy oder Computer
Espruino 2v05 (klein)         RØK im Browser
└ board/f07.js  Bauteile      └ src/band/store.ts   Verbindung, Abgleich
  └ core/       Oberfläche,     ├ src/band/plan.ts  Plan, Zuordnung, Tageswerte
                Messung,        └ band/link/        Übertragung
                Training              ▲
                   └──── Bluetooth ───┘
```

Erholung, Belastung und Schlafwertung rechnet nur RØK (`src/lib/vital.ts`, `src/lib/adapt.ts`). Das Armband bekommt das Ergebnis.

`firmware/core` kennt keine Bauteile. Derselbe Code läuft im Armband, im Simulator und in RØK bei der Auswertung. So rechnen alle drei gleich.

## Ohne Handy
Das Armband speichert je fünf Minuten Schritte, Bewegung und Puls, gut drei Wochen lang. RØK holt bei jedem Abgleich die fehlenden Tage. Der Trainingsplan liegt ganz am Armband. Ohne Verbindung bestätigte Sätze meldet es später nach, mit der richtigen Uhrzeit. Bis zu sechs Trainings mit Puls warten auf die Übertragung.

## Training
1. Startet in RØK ein Krafttraining, geht der ganze Plan ans Armband.
2. Abhaken am Handy verschiebt die Stelle am Armband und startet dort die Pause.
3. Bestätigen am Armband hakt den Satz in RØK ab. Gewicht und Wiederholungen kommen aus dem Eintrag oder dem Vorwert, so wie beim Abhaken am Handy. Fehlt beides, fragt RØK nach.
4. Zehn Sekunden vor Pausenende vibriert es kurz, am Ende deutlich.
5. Nach dem Training ordnet RØK den Puls über Kennung oder Uhrzeit zu.

## Tageswerte in RØK
Schritte, Schlaf und Ruhepuls liegen dort, wo auch die Werte von Garmin und Apple Health liegen. Welche Quelle an einem Tag zählt, entscheidet `src/lib/sources.ts`. Die übrigen Werte bleiben als Vergleich erhalten. Gespeichert wird nur mit Einwilligung zu Gesundheitsdaten. Werte aus dem Simulator sind gekennzeichnet und werden nicht gespeichert.

## Speicherplan am Armband
Kleine Dateien (Schriften, Einstellungen, wartende Trainings) liegen im Dateispeicher von Espruino, 64 KB. Der feste Bereich in Bank 2 ab 0x4b000 hat 27 Seiten zu 4 KB:

| Seite | Inhalt |
|---|---|
| 0–7 | Tageswerte, drei Tage je Seite, im Kreis |
| 8–11 | zwei Trainingspläne, je bis 128 Sätze |
| 12 | Puls des laufenden Trainings |
| 13–19, 20–26 | zwei Plätze für die Bandsoftware |

Schreiben außerhalb dieses Bereichs ist gesperrt. Ein Aufspielen über DFU überschreibt Bank 2, danach muss RØK neu eingerichtet werden.

## Update
Die neue Fassung kommt in den freien Platz. Erst wenn die Prüfsumme stimmt, wird umgeschaltet. Bricht die Übertragung ab, läuft die alte Fassung weiter. Startet eine Fassung dreimal hintereinander keine 30 Sekunden lang, bleibt sie aus und das Armband meldet sich als „ROEK Werkstatt“.

## Übertragung
Bluetooth-Dienst Nordic UART, eine JSON-Zeile je Nachricht. Beim ersten Mal zeigt das Armband einen vierstelligen Code, danach gilt ein zufälliger Schlüssel. Ohne Schlüssel gibt das Armband nichts heraus. Die Verbindung selbst ist nicht zusätzlich verschlüsselt. Wer in Funkreichweite mit Fachwissen mitliest, könnte Werte sehen.

| Handy an Armband | |
|---|---|
| `hi`, `pair`, `forget` | anmelden, koppeln, trennen |
| `time`, `cfg`, `find` | Uhrzeit, Einstellungen, suchen |
| `wo`, `ws`, `pos`, `end` | Plan, Satz, Stelle und Pause, Ende |
| `ak`, `gw`, `dw` | bestätigter Satz erhalten, Trainings holen, löschen |
| `get`, `up` | Tageswerte holen, Update |
| `day` | Erholung und Belastung von heute fürs Zifferblatt |

| Armband an Handy | |
|---|---|
| `st`, `cfg` | Status, Einstellungen |
| `done`, `hr` | Satz bestätigt, Puls |
| `w`, `wh`, `we`, `r` | Training mit Puls, Tageswerte |

## Einschränkungen
Nur Espruino 2v05.107 „minimal“ wird unterstützt. Die große Fassung braucht einen geänderten Bootloader und damit ein höheres Risiko. Sie ist nicht nötig und die Einrichtungsseite lehnt sie ab.
