# RØK FUEL

Freiwillige Erweiterung für Ernährungstagebuch, Rezepte und Essensplanung. Standardmäßig aus, auch jede Teilfunktion. Der gesamte Bereich wird erst geladen, wenn er eingeschaltet ist. Einschalten: Profil, Erweiterungen, RØK FUEL.

## Aufbau
| Datei | Aufgabe |
|---|---|
| `src/fuel/core.ts` | Summen, Einheiten, Ziele, Vollständigkeit |
| `src/fuel/recipes.ts`, `src/fuel/data/` | Rezepte, Zutaten, Filter, Allergene, Richtwerte |
| `src/fuel/planner.ts` | Wochenplan und Vorschläge, regelbasiert auf dem Gerät |
| `src/fuel/foods.ts` | Grundlebensmittel, Produktsuche, Barcode-Abfrage |
| `src/fuel/scan.tsx`, `label.ts` | Barcode-Kamera, Nährwerttabelle |
| `src/fuel/store.ts` | Einträge, Einkaufsliste, Export, Löschen |

## Regeln
- Fehlende Angaben gelten als unbekannt, nie als null. Summen nennen dann einen Mindestwert.
- Ein Tag ist vollständig, wenn er abgeschlossen wurde oder jede Hauptmahlzeit einen Eintrag mit bekannter Energie hat. Nur solche Tage zählen im Durchschnitt.
- Ziele unter 1.200 kcal speichert und plant RØK nicht. Aktivitätskalorien werden nur angezeigt.
- Nach einem reichhaltigen Tag bleiben normale Mahlzeiten im Plan. Ausgelassene Mahlzeiten werden nicht nachgeholt.
- Eingetragene, fixierte, selbst geplante und freigehaltene Mahlzeiten verändert der Planer nicht.
- Allergien schließen Rezepte hart aus. Zutaten, die je nach Produkt etwas enthalten können, sind gekennzeichnet und auf Wunsch ebenfalls ausgeschlossen.
- Verschobene Trainings lösen nur ein Angebot zum Neuberechnen aus.
- Vorschläge nach dem Training erscheinen nur, wenn „Nach dem Training“ eingeschaltet ist. Die letzten 40 Vorschläge werden zurückgestellt.

## Daten
- **Bundeslebensmittelschlüssel 4.0**, Max Rubner-Institut (2025), CC BY 4.0, <https://blsdb.de>, DOI 10.25826/Data20251217-134202-0. `scripts/fuel-daten.py` kürzt die Tabelle auf Name und acht Nährwerte. Rezepte rechnen mit rohen Zutaten, Gewürze sind nicht eingerechnet.
- **Open Food Facts**, Datenbank unter ODbL, <https://world.openfoodfacts.org>. Abfrage nur bei Suche oder Barcode, höchstens alle sechs Sekunden eine Suche. Verwendete Produkte bleiben als eigene Quelle gekennzeichnet auf dem Gerät und werden nicht mit der amtlichen Tabelle zusammengeführt.
- **Kosten** sind Annahmen je Kilo aus `zutaten.txt`, keine Marktpreise. Eigene Preise haben Vorrang.

Neue Rezepte: Block in `src/fuel/data/rezepte-*.txt` ergänzen. Zeile 1 enthält Kennung, Name, Mahlzeiten (F, M, A, S), Portionen, Minuten (+ Wartezeit), Schwierigkeit, Bild, Geräte, Merkmale und Küche; danach Zutaten, Schritte, `T:` Austausch und `H:` Haltbarkeit. `npm test` prüft Mengen, Nährwerte und Kategorien.

## Speicherung
Tabellen `foods`, `foodlog`, `fooddays`, `recipes`, `pantry`, `shopping`, `mealplans` auf dem Gerät. Sobald der Server die Tabellen kennt (Migration `fuel`), gleichen sie bei Angemeldeten wie Trainings über `public.records` ab, geschützt durch dieselben Zeilenregeln. Rezeptfotos bleiben auf dem Gerät. In der Verwaltung ist nur der Schalter `fuel` sichtbar, keine Einträge und keine Zahl der Nutzer. Ausschalten löscht nichts, „FUEL-Daten endgültig löschen“ entfernt alles auch aus der Sicherung.

Gemeinsam kochen speichert Gerichte, mitgeteilte Portionen und die gemeinsame Einkaufsliste in `soc.dishes` und `soc.groceries`. Beim Trennen werden sie gelöscht. Ziele, Körperwerte und Tagebuch werden nicht übertragen.
