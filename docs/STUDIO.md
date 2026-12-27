# RØK STUDIO

Freiwillige Erweiterung für Trainingsprogramme, Cover und Sammlungen. Standardmäßig aus. Einschalten: Profil, Erweiterungen, RØK STUDIO. Ausgeschaltet lädt die App nichts davon, fragt nichts ab und zeigt nur die Zeile in den Erweiterungen.

## Aufbau
| Datei | Aufgabe |
|---|---|
| `src/studio/model.ts` | Datenformen, Remix, Fortschritt, Auswahl, Prüfung fremder Inhalte |
| `src/studio/originals.ts` | Zehn mitgelieferte Programme mit Covern |
| `src/studio/cover.ts` | Zeichnet Cover für Vorschau, Export, Story und Poster |
| `src/studio/store.ts` | Speichern, Programm beginnen, Phasen, Löschen |
| `src/studio/net.ts`, `live.ts`, `drops.ts` | Gemeinschaft, Aktivität, Veröffentlichungen von RØK |
| `src/studio/Editor.tsx`, `Remix.tsx`, `Social.tsx` | Eigene Pakete, geladen erst beim Öffnen |
| `supabase/migrations/*_studio_*.sql` | Tabellen im Schema `stu`, Rechte, Funktionen |

## Regeln
- Ein begonnenes Programm legt gewöhnliche Vorlagen und auf Wunsch Planeinträge an. Es läuft auch ohne Studio und ohne Server weiter.
- Fortschritt zählt absolvierte Einheiten, nicht Kalenderwochen. Jede Einheit füllt den frühesten offenen Termin ihrer Art.
- Phasen passen Sätze und Wiederholungen an. Selbst veränderte Vorlagen bleiben unangetastet.
- Remixes behalten ihre Quelle. Das Original wird nie verändert. Ob ein Remix veröffentlicht werden darf, bestimmt die Quelle, geprüft am Server.
- Neue Fassungen gespeicherter Programme werden angeboten, nie von selbst übernommen.
- Daily Mix und „Für dich“ rechnen auf dem Gerät und brauchen die Einwilligung für Trainingsempfehlungen. Die Auswahl steht einen Tag lang fest.
- „Beliebt“ zeigt nur, was mindestens drei Personen in 60 Tagen begonnen oder gespeichert haben. Leere Bereiche erscheinen nicht.
- Bewertungen setzen eine absolvierte, gesicherte Einheit voraus. Eigene Programme lassen sich nicht bewerten.
- Cover speichern die einzelnen Ebenen und bleiben bearbeitbar. Veröffentlicht wird nur das fertige Bild.

## Rechte
Alle Tabellen im Schema `stu` sind geschlossen. Der Zugriff läuft über `public.studio(jsonb)` mit Prüfung je Aktion, Veröffentlichungen von RØK über `public.studio_drops()`. Programme werden am Server auf bekannte Felder gekürzt und können keine Gewichte enthalten. Bilder liegen im Bereich `studio` unter der Kennung des Kontos, höchstens 700 KB je Bild, 50 MB und 400 Bilder je Konto. Lesen darf sie nur, wer den zugehörigen Inhalt sehen darf.

Profile sind anfangs privat, Aktivität ist anfangs aus. Aktivität enthält Programm und Einheit, bei Trainings ohne Programm nur „Training“. Blockieren trennt beide Seiten vollständig.

## Veröffentlichungen
Unter Verwaltung, Studio entstehen Drops mit Text, Cover, Programmen, Cover-Vorlagen, Sammlungen und einer Challenge. Gestaltet wird in der App: Studio, Einstellungen, „Als Datei exportieren“, dann in der Verwaltung übernehmen. Entwürfe und geplante Drops gibt der Server nicht heraus. Die App fragt höchstens stündlich bei geöffnetem Studio und nur, wenn „Neuigkeiten abrufen“ eingeschaltet ist.

## Grenzen
- Bilder und gemeinsame Sammlungen anderer brauchen beim ersten Öffnen Internet. Gemeinsame Sammlungen gleichen sich alle 20 Sekunden ab, solange sie geöffnet sind, und lassen sich offline nur ansehen.
- Links öffnen auf dem iPhone Safari statt der installierten App. Dort den Link in die Suche im Studio einfügen.
- Eigene Rezepte aus FUEL bleiben privat und wandern nicht in geteilte Sammlungen.
