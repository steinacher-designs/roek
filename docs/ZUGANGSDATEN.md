# Zugangsdaten Schritt für Schritt

Für Krafttraining, Plan, Analyse, Auszeichnungen, Dateiimport und den Scanner auf dem Gerät brauchst du **nichts** davon. Jeder Abschnitt ist freiwillig. Garmin und Strava setzen Abschnitt 1 voraus.

| Dienst | Wofür | Kosten | Was du brauchst |
|---|---|---|---|
| GitHub Pages | App ins Netz stellen | kostenlos bei öffentlichem Repository | GitHub-Konto |
| Supabase | Sicherung, Abgleich, Backend für Garmin und Strava | kostenloser Tarif reicht | Projekt-Adresse, Publishable Key |
| Garmin Personal API | Aktivitäten direkt von der Uhr | nach aktuellen Berichten kostenlos, Garmin nennt auf der Seite keinen Preis | persönlicher API-Schlüssel |
| Strava | nur falls du nicht mit Garmin aufzeichnest | Strava-Abo nötig | Client-ID, Client-Secret |
| Bilderkennung | genauere Handschrifterkennung | pro Seite | API-Schlüssel |

**Empfehlung für Garmin-Nutzer:** Abschnitte 1 und 2 genügen. Der Umweg über Strava ist nicht nötig.

---

## 1. Supabase

### Projekt anlegen
1. Auf <https://supabase.com> anmelden, **New project** wählen, Region in Europa nehmen (zum Beispiel Frankfurt).
2. Das Datenbankpasswort im Passwortmanager ablegen.
3. Die **Project ID** notieren: der erste Teil der Adresse `https://PROJECT-ID.supabase.co`.

### Datenbank und Funktionen installieren
Im Projektordner im Terminal (Node 22 nötig):

```bash
npx supabase login
npx supabase link --project-ref PROJECT-ID
npx supabase db push
cp supabase/.env.example supabase/.env
```

`supabase/.env` öffnen und ausfüllen:
- `APP_URL`: Adresse deiner App, etwa `https://dein-name.github.io/roek/`
- `TOKEN_KEY`: Ausgabe von `openssl rand -hex 32`

```bash
npx supabase secrets set --env-file supabase/.env
npx supabase functions deploy
```

Ohne Terminal: Den Inhalt von `supabase/migrations/20261224000000_roek.sql` im **SQL Editor** ausführen. Das reicht für Sicherung und Abgleich. Die Funktionen brauchen das Terminal.

### Anmeldung einstellen
Unter **Authentication → URL Configuration** bei **Site URL** deine App-Adresse eintragen, damit der Link in der Bestätigungsmail stimmt.

### In der App hinterlegen
1. **Project Settings → API Keys** öffnen, den **Publishable Key** (`sb_publishable_…`) kopieren.
2. In RØK: **Profil → Verbindungen → Cloud einrichten**. Adresse und Schlüssel einsetzen.
3. **Anmelden → Neues Konto**, Mail bestätigen, anmelden. Der erste Abgleich startet von selbst.
4. Danach in Supabase unter **Authentication → Sign In / Providers** neue Registrierungen abschalten. So kann sich niemand sonst in deinem Projekt anmelden.

Der **Secret Key** gehört niemals in die App. RØK lehnt ihn ab.

Gut zu wissen: Supabase kann kostenlose Projekte nach längerer Inaktivität pausieren. Deine Daten auf dem Gerät betrifft das nicht. Im Dashboard lässt sich das Projekt wieder starten.

---

## 2. Garmin

Garmin bietet seit Oktober 2026 einen offiziellen persönlichen Zugang für die eigenen Daten. Eine Freigabe als Entwickler ist dafür nicht nötig.

1. <https://connect.garmin.com/app/settings/personalApiToken> im Browser öffnen und anmelden.
2. **Create Key**, Bedingungen lesen und annehmen, Laufzeit wählen (30 Tage bis ein Jahr).
3. Den Schlüssel kopieren. Er wird nur einmal angezeigt.
4. In RØK: **Profil → Verbindungen → Garmin verbinden**, einsetzen, **Verbinden**.

Der Schlüssel geht direkt an deine Funktion `garmin` und wird dort mit `TOKEN_KEY` verschlüsselt gespeichert. Danach gleicht RØK beim Öffnen ab, höchstens alle 15 Minuten. Läuft der Schlüssel ab, meldet die App das, und du hinterlegst einen neuen.

Garmin erlaubt diesen Zugang nur für persönliche, nicht kommerzielle Nutzung der eigenen Daten.

### Garmin-Partnerprogramm (nur wenn du RØK für andere betreibst)
Die Funktion `garmin-partner` ist für die Activity API mit OAuth 2.0 und Push vorbereitet. Aktiv wird sie nach Garmins Freigabe:
1. Zugang beantragen: <https://developer.garmin.com/gc-developer-program/overview/>
2. `GARMIN_CLIENT_ID`, `GARMIN_CLIENT_SECRET` und ein selbst gewähltes `GARMIN_PUSH_SECRET` als Secrets setzen.
3. Im Garmin-Portal als Redirect-URL `https://PROJECT-ID.supabase.co/functions/v1/garmin-partner` und als Push-Adresse für Activities und Deregistrations dieselbe Adresse mit `?push=DEIN_PUSH_SECRET` eintragen.

---

## 3. Strava (nur ohne Garmin sinnvoll)

Seit Juni 2026 verlangt Strava für eigene API-Zugänge im Standard Tier ein aktives Strava-Abo.

1. <https://www.strava.com/settings/api> öffnen und eine Anwendung anlegen.
2. **Authorization Callback Domain**: `PROJECT-ID.supabase.co` (ohne https, ohne Pfad).
3. In `supabase/.env` `STRAVA_CLIENT_ID` und `STRAVA_CLIENT_SECRET` eintragen, dann:
   ```bash
   npx supabase secrets set --env-file supabase/.env
   ```
4. In RØK: **Verbindungen → Strava verbinden**. Das Häkchen für Aktivitäten gesetzt lassen.

Ab 4. Januar 2027 stellt Strava die API-Adresse um. Dann in `supabase/.env` die Zeile `STRAVA_API_URL=https://api-v3.strava.com` aktivieren und den Befehl aus Schritt 3 wiederholen.

---

## 4. Trainingsbuch-Scanner

| Erkennung | Einrichtung | Eignung |
|---|---|---|
| Gedruckte Seiten | keine | Tabellen und Computerschrift. Dateien liegen in der App |
| Handschrift, lokal | keine, beim ersten Mal rund 65 MB Download | Klare Handschrift. Pro Zeile etwa eine bis mehrere Sekunden |
| Handschrift, Cloud | eigener Schlüssel | Schwierige Seiten, Tabellen, Abkürzungen |

Für die Cloud-Erkennung:
1. Auf <https://example.com> einen API-Schlüssel anlegen und ein Ausgabenlimit setzen.
2. In `supabase/.env` `SCAN_API_KEY` eintragen und die Secrets erneut hochladen.
3. In RØK beim Scannen **Handschrift, Cloud** wählen. Vor der ersten Übertragung fragt die App nach deiner Zustimmung.

`SCAN_PAGES_PER_DAY` begrenzt die Seiten pro Tag, Standard sind 30.

---

## Wenn etwas nicht klappt

| Meldung | Lösung |
|---|---|
| Die Funktion „…“ ist noch nicht installiert | `npx supabase functions deploy` ausführen |
| Die Datenbank ist noch nicht eingerichtet | `npx supabase db push` ausführen |
| Im Backend fehlt das Secret … | Wert in `supabase/.env` ergänzen und hochladen |
| Keine Verbindung | `APP_URL` muss zur Adresse passen, unter der du die App öffnest |
| Strava: Anfrage abgelaufen | Erneut verbinden, der Vorgang gilt zehn Minuten |
