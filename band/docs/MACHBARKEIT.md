# Machbarkeit

## Ergebnis
Das F07 lässt sich nach den gefundenen Quellen ohne Öffnen und ohne Lötkolben über Bluetooth mit eigener Software betreiben. Als Grundlage dient Espruino in der kleinen Fassung für das F07. Der Bootloader bleibt dabei unverändert. Ob das gelieferte Armband dieselbe Hardware hat, zeigt erst die Prüfung nach der Lieferung.

## Belegt durch Quellen

| Punkt | Quelle |
|---|---|
| Chip nRF52832, Display 0,96 Zoll mit 80 × 160 Punkten, IP68, rund 23 g | Verpackung |
| Bootloader von Nordic (SDK 11) mit zwei Speicherbänken, nimmt unsignierte Pakete an | [1] |
| Speicherplan: Funkteil bis 0x1bfff, Bank 1 ab 0x1c000, Bank 2 von 0x4b000 bis 0x79fff, Bootloader ab 0x7a000 | [1] |
| Eine wichtige Angabe im Chip (UICR 0x10001018) fehlt ab Werk. Ein Update von Bootloader oder Funkteil macht das Armband deshalb unbrauchbar. | [1] |
| Anschlüsse von Display, Akku, Taste, Motor, Bewegungssensor, Pulslicht | [1] |
| Display-Treiber ST7735 und Startfolge | [1], [2] |
| Fertige kleine Espruino-Fassung 2v05.107, passt in eine Bank | [1] |
| Baugleiche Geräte wurden auch aus dem laufenden Betrieb über Bluetooth umgestellt und melden sich dann als „DfuTarg“ | [3] |
| Es gibt mehrere Fassungen der Herstellersoftware. Ohne die passende Nummer ist das Zurückspielen nicht gesichert. | [4] |
| Ähnliche Geräte mit anderem Innenleben sind im Umlauf, etwa F07 Max | [1] |
| Zulassung 2AONX-F07 vom Jänner 2018 mit Innenfotos | [5] |

## Widerspruch
Auf der Verpackung steht der Bewegungssensor **BMA253**. Die Quelle fand in ihren Geräten **BMA222E oder BMA223**. Die Software erkennt beide an ihrer Kennung und startet ohne Bewegungsdaten, falls es ein dritter ist.

## Annahmen
- Drehung und Farbreihenfolge des Displays entsprechen dem Beispiel der Quelle.
- Der Pulssensor ist ein einfacher Lichtsensor am Analogeingang. Die Quelle beschreibt ihn nur als unbekannte Schaltung, die danach aussieht.
- Der Zusammenhang zwischen Akkuspannung und Prozent ist eine übliche Kennlinie.
- Bank 2 ist im laufenden Betrieb frei. Das folgt aus dem Speicherplan und der Größe der kleinen Fassung (endet bei 0x43a7c).

## Erst am Gerät prüfbar
Genaue Variante, Fassung der Herstellersoftware, Sensorkennung, Bild, Lesbarkeit der Helligkeitsstufen, Stärke der Vibration, Signal des Pulssensors, Verhalten der Taste, Akkulaufzeit, Funkreichweite.

## Funktionen

| Funktion | Stand | Grund |
|---|---|---|
| Uhr, Datum, vier Ziffernblätter, Akku, Schritte, Wecker, Pausentimer, Trainingsmodus, Helligkeit, Stealth | gebaut | |
| Puls und Ruhepuls | gebaut, vorläufig | Hängt vom unbekannten Sensor ab. Bei unklarem Signal zeigt das Armband keinen Wert. |
| Schlafdauer | gebaut, vorläufig | Aus Ruhe und Tragezeit geschätzt. Langes ruhiges Liegen kann als Schlaf zählen. |
| Armheben | gebaut | Wird einmal angelernt, weil die Einbaulage unbekannt ist. Kostet Akku. |
| Benachrichtigungen vom iPhone | nicht gebaut | Dafür müsste sich das Armband mit den iPhone-Benachrichtigungen koppeln. Die kleine Espruino-Fassung bietet das nicht. Vibriert wird bei Pause, Wecker und Suche. |
| Sätze selbst erkennen, Wiederholungen zählen, Übungen erkennen | nicht gebaut | Das Armband liefert 15 grobe Bewegungswerte je Sekunde und keine Drehung. Ohne Aufnahmen am echten Gerät wäre jede Zahl geraten. |
| HRV, Stress | nicht gebaut | Braucht den Abstand einzelner Herzschläge auf wenige Millisekunden genau. 25 Messungen je Sekunde reichen dafür nicht. |
| Schlafphasen | nicht gebaut | Aus Bewegung und Puls alleine nur eine Vermutung. |
| Eigener Erholungswert | nicht gebaut | RØK ADAPT rechnet schon nachvollziehbar aus Schlaf, Ruhepuls und Belastung. Die Werte des Armbands fließen dort ein. |

## Falls das Aufspielen nicht möglich ist
Dann bleibt die Herstellersoftware drauf. Ihre Bluetooth-Schnittstelle ist nicht öffentlich beschrieben. Mit den Bildern aus nRF Connect lässt sich sehen, welche Dienste sie anbietet. Schritte und Puls wären eventuell lesbar, ein eigener Trainingsmodus nicht.

## Quellen
1. github.com/fanoush/ds-d6, Ordner `espruino/DFU/F07` (Stand 4b7154b)
2. gist.github.com/fanoush/7f12afc474be509a37f13aa558e5f6dd
3. Diskussionen im Chat des Projekts ds-d6
4. forum.espruino.com/conversations/364591
5. fccid.io/2AONX-F07
6. Register des Bewegungssensors: Linux-Kernel, `bmc150-accel-core.c`
