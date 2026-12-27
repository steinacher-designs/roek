# RØK COMBAT

Freiwillige Erweiterung: ein Technikbuch für BJJ, Judo und andere Kampfsportarten. Standardmäßig aus. Einschalten: Profil, Erweiterungen, RØK COMBAT. Der Zugang liegt danach im Bereich Training. Ausgeschaltet lädt die App nichts davon. Gespeicherte Inhalte bleiben erhalten.

## Aufbau
| Datei | Aufgabe |
|---|---|
| `src/combat/model.ts` | Datenformen, Kategorien, Suche, Links lesen, Systeme ordnen |
| `src/combat/store.ts` | Speichern, Löschen, Verknüpfen, Vorschaubilder, Export |
| `src/combat/index.tsx`, `Move.tsx` | Bibliothek, Favoriten, Technik ansehen und bearbeiten |
| `src/combat/Videos.tsx` | Videos und Links, Wiedergabe, Zeitstempel, Schnellspeicherung |
| `src/combat/Systems.tsx` | Abfolgen, Verzweigungen, Flow-Map |
| `src/combat/Setup.tsx` | Sportarten, Kategorien, Einstellungen |
| `supabase/functions/video` | Titel und Vorschaubild zu einem Link |

Die Tabellen heißen `moves`, `movecats` und `systems`. Mit Konto gleichen sie sich wie alle anderen Daten ab und liegen in der Sicherung.

## Regeln
- Pflicht ist nur der Name einer Technik. Alles andere lässt sich später ergänzen.
- Die mitgelieferten Kategorien sind gewöhnliche Einträge und lassen sich umbenennen, sortieren und löschen. Techniken einer gelöschten Kategorie bleiben erhalten.
- Verknüpfungen gelten in beide Richtungen.
- Die Suche läuft auf dem Gerät und umfasst Namen, alternative Namen, Kategorien, Tags, Notizen und Videotitel.
- Wird eine Technik aus einem System entfernt, rücken die folgenden Schritte nach.

## Videos
Videos werden nicht heruntergeladen, gespeichert werden Link, Titel und ein kleines Vorschaubild. Die Abfrage läuft über die Funktion `video` und nutzt nur kostenlose Auskünfte ohne Schlüssel.

| Quelle | Titel und Bild | Wiedergabe in der App |
|---|---|---|
| YouTube, Shorts | ja | ja, ab Zeitstempel |
| Vimeo | ja | ja, ab Zeitstempel |
| TikTok | nur wenn TikTok antwortet, zurzeit nicht, sonst eigener Titel | ja |
| Instagram Reels | nein, eigener Titel | ja, wenn der Beitrag öffentlich ist |
| Andere Websites | nein, eigener Titel | öffnet den Browser |

Erst beim Abspielen verbindet sich das Gerät mit dem Anbieter.

## Grenzen
- Web-Apps erscheinen auf dem iPhone nicht im Teilen-Menü. Dort den Link kopieren und in RØK einfügen.
- Ob ein Video eingebettet abgespielt werden darf, bestimmt der Anbieter. Der Link zum Öffnen bleibt immer verfügbar.
- Wiedergabe sowie Titel und Bild brauchen Internet, alles andere funktioniert offline.
