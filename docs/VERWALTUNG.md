# Verwaltung

Die Verwaltung unter `/admin/` ist eine eigene Anwendung mit eigenem Build, eigener Anmeldung und eigenem Service Worker. Die App enthält davon nichts.

## Erster Zugang

1. In der App ein Konto anlegen: **Profil → Verbindungen → Anmelden → Neues Konto**. Für die Verwaltung eignet sich eine eigene Adresse, getrennt vom persönlichen Trainingskonto.
2. Den [SQL-Editor von Supabase](https://supabase.com/dashboard/project/enbefixlrmccsfiikbth/sql/new) öffnen und einmal ausführen:
   ```sql
   select adm.make_owner('mail@adresse');
   ```
   Der Befehl wirkt nur, solange es keinen Eigentümer gibt.
3. Unter `/admin/` mit E-Mail und Passwort dieses Kontos anmelden.

Ein zweiter Faktor ist freiwillig: **Einstellungen → Zweiter Faktor → Gerät hinzufügen**. Danach verlangt die Anmeldung zusätzlich den Code. Ohne ihn schützt nur das Passwort den Zugang, es sollte lang sein und nirgends sonst verwendet werden.

Handy mit dem Code verloren: im SQL-Editor `select adm.reset_mfa('mail@adresse');` ausführen. Danach reichen E-Mail und Passwort.

Mit eingerichtetem zweiten Faktor verlangt Supabase für dieses Konto auch bei einer Passwortänderung den Code.

## Rollen

| Rolle | Darf |
|---|---|
| Eigentümer | alles, auch Konten löschen, Zugangslinks erzeugen, Rollen und Aufbewahrung festlegen |
| Admin | Konten sperren, Beta-Zugang, Nachrichten, Funktionen, Inhalte, Protokoll |
| Support | Konten ansehen, Feedback bearbeiten |
| Nur lesen | Statistik, Inhalte, System |

Neue Konten haben keine Rolle. Rollen vergibt nur der Eigentümer.

## Schutz

- Browser erreichen das Schema `adm` nicht. Einziger Eingang ist die Edge Function `admin`. Sie verlangt eine Anmeldung mit Passwort, die höchstens zwölf Stunden alt ist, und eine Rolle. Ist ein zweiter Faktor eingerichtet, ist auch der nötig.
- Die Rolle prüft die Datenbank bei jeder Aktion neu. Ein Entzug wirkt sofort.
- Nach 20 abgewiesenen Zugriffen je Stunde und Anschluss ist der Zugang für eine Stunde gesperrt.
- Die Sitzung liegt nur im geöffneten Tab und endet nach 30 Minuten ohne Bedienung.
- Jede Änderung und jeder Blick in ein Konto steht im Protokoll. Einträge lassen sich nicht ändern.
- Der Service Worker speichert nur die Oberfläche, keine Antworten des Servers.
- Trainings, Körperwerte, Fotos und private Nachrichten sind nicht abrufbar.

## Statistik

Gezählt wird nur auf Geräten, auf denen die Statistik unter **Profil → Datenschutz & Datenverwaltung** eingeschaltet ist. Übertragen werden feste Ereignisnamen, Zeitpunkt, Sportart, Dauer in Minuten, mitgelieferte Vorlage, App-Version, Betriebssystem, Browser und Gerätetyp, dazu eine zufällige Kennung ohne Bezug zum Konto. Beim Ausschalten werden alle Daten dieser Kennung gelöscht. Werte vor der ersten Zustimmung gibt es nicht.

Registrierungen und Feedback sind vollständig. Letzte Aktivität, Version und Erweiterungen eines Kontos gibt es nur, wenn „Zusätzliche Angaben zu deinem Konto“ erlaubt ist. Ein Widerruf löscht sie.

Fristen: Statistik 395 Tage, Fehlerberichte 90 Tage, Protokoll und Feedback 730 Tage. Die ersten drei sind unter **Einstellungen** änderbar.

## Datenschutz

Der Bereich **Datenschutz** zeigt Entscheidungen, Widerrufe, offene Konten, Fassungen und die Zustimmung je Kategorie als Summen, ab der Rolle Support. Anteile erscheinen erst ab fünf Konten. Wer welche Entscheidung getroffen hat, gibt der Server nicht heraus. Entscheidungen ohne Konto bleiben auf dem Gerät und fehlen in den Zahlen.

## Inhalte und Funktionen

- Veröffentlichte Inhalte kommen beim nächsten Öffnen auf die Geräte. Eigene Übungen und selbst geänderte Einträge bleiben unberührt. Zurückgezogene Einträge, die in Trainings vorkommen, wandern ins Archiv.
- Ausgeschaltete Funktionen sperrt zusätzlich die Datenbank. Vorhandene Daten bleiben erhalten.
- Bei Wartung pausieren Abgleich und DUO. Trainings speichert das Gerät und gleicht sie danach ab.

## Studio

- **Drops:** Veröffentlichungen für RØK STUDIO entwerfen, planen, veröffentlichen und zurückziehen. Ablauf: [STUDIO.md](STUDIO.md).
- **Meldungen:** Inhalte ausblenden oder bestehen lassen, Studio-Profile sperren. Angezeigt wird nur, was gemeldet wurde.
- Support sieht den Bereich, Änderungen brauchen die Rolle Admin. Der Server prüft das bei jeder Aktion.

## Grenzen

- Eine Sperre verhindert neue Anmeldungen sofort. Eine laufende Sitzung endet spätestens nach etwa einer Stunde.
- E-Mails zum Zurücksetzen erreichen fremde Adressen erst mit eigenem Mailversand (SMTP). Bis dahin kann der Eigentümer einen Zugangslink erzeugen.
- Geplante Nachrichten erscheinen ohne Push.
