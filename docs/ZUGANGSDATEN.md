# Zugangsdaten Schritt für Schritt

Für Krafttraining, Warm-up, Plan, Analyse, Rückblicke, Dateiimport, Apple-Export und den Scanner auf dem Gerät brauchst du **nichts** davon. Garmin und Strava setzen Abschnitt 1 voraus. Alles geht im Browser.

| Dienst | Wofür | Kosten | Was du brauchst |
|---|---|---|---|
| Server | Sicherung, Abgleich, Garmin und Strava | kostenloser Tarif | ist eingerichtet, nur ein Konto in der App |
| Garmin | Aktivitäten, Schlaf, HRV, Ruhepuls, Schritte direkt von der Uhr | nach aktuellen Berichten kostenlos | persönlicher Schlüssel |
| Strava | neue Aktivitäten von selbst, Krafttrainings senden | Strava-Abo nötig | Client-ID, Client-Secret |
| Apple Health | heute über den Export, später über eine iPhone-App | kostenlos, iPhone-App 99 USD im Jahr | siehe [APPLE-HEALTH.md](APPLE-HEALTH.md) |

**Du hast eine Garmin-Uhr? Dann nimm Garmin direkt.** Es kostet nichts extra, die Daten bleiben dauerhaft in RØK und dürfen in geteilte Rückblicke. Bei Strava ist beides nicht erlaubt (siehe unten). Beide gleichzeitig geht auch, Doppeltes erkennt RØK.

---

## 1. Server und Konto

Der Server ist fertig eingerichtet: Supabase-Projekt **roek** in Frankfurt, kostenloser Tarif, Datenbank und Funktionen laufen. Die App kennt ihn schon.

Du musst nur ein Konto anlegen: **Profil → Verbindungen → Anmelden → Neues Konto**, E-Mail und ein selbst gewähltes Passwort ab 8 Zeichen. Danach bist du sofort angemeldet, eine Bestätigungsmail gibt es nicht. Was schon auf dem Gerät ist, bleibt und wird mit dem Konto zusammengeführt. Der Stand davor liegt unter **Profil → Sichern, Export und Löschen → Stand vor der ersten Anmeldung**.

Warum keine Bestätigungsmail: Der kostenlose Maildienst von Supabase stellt nur an Adressen des eigenen Supabase-Teams zu. Alle anderen Konten blieben für immer unbestätigt. RØK legt Konten deshalb über die eigene Funktion `signup` an, mit Obergrenze pro Stunde.

Empfohlen, je eine Minute:
- **Passwort vergessen einschalten:** <https://supabase.com/dashboard/project/enbefixlrmccsfiikbth/auth/url-configuration>, bei **Site URL** `https://steinacher-designs.github.io/roek/` eintragen und speichern. Ohne diesen Schritt führt der Link in der Mail ins Leere. Die Mail kommt nur an, wenn dein RØK-Konto dieselbe Adresse hat wie dein Supabase-Zugang. Für andere Adressen braucht es einen eigenen Mailversand (SMTP).
- **Fremde Konten sperren:** <https://supabase.com/dashboard/project/enbefixlrmccsfiikbth/auth/providers>, nach deiner Registrierung **und der deiner Duo- oder Battle-Partner** **Allow new users to sign up** ausschalten. Sonst kann jeder, der die App öffnet, ein Konto auf deinem Server anlegen. Fremde Daten sieht dabei niemand.

### DUO, BATTLE und FOR YOU.
Am Server ist nichts mehr zu tun. So verbindet ihr euch:
1. Beide legen in RØK ein Konto an, siehe oben.
2. Beide schalten unter **Profil → Erweiterungen** ein, was sie nutzen möchten.
3. Eine Person tippt auf der Startseite oben auf das Symbol, dann **Person einladen**, und schickt den Code.
4. Die andere Person trägt den Code ein. Am iPhone in der installierten App, nicht in Safari.
5. Die erste Person bestätigt. Beide wählen, was die andere sehen darf.

Hinweise auf dem Sperrbildschirm sind freiwillig. Am iPhone gehen sie nur, wenn RØK auf dem Home-Bildschirm liegt.

### Eigener Server an anderer Stelle
Adresse und öffentlicher Schlüssel stehen in `.env.production`. Für ein neues Projekt dort beide Werte tauschen, `APP_URL` als Secret setzen und die Secrets `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD` und `SUPABASE_PROJECT_ID` in GitHub anlegen. **Actions → Backend einrichten** erledigt den Rest.

Der **Secret Key** gehört niemals in die App. RØK lehnt ihn ab.

Gut zu wissen: Supabase kann kostenlose Projekte nach längerer Inaktivität pausieren. Deine Daten auf dem Gerät betrifft das nicht.

---

## 2. Garmin

Garmin bietet einen offiziellen persönlichen Zugang für die eigenen Daten.

1. <https://connect.garmin.com/app/settings/personalApiToken> im Browser öffnen und anmelden.
2. **Create Key**, Bedingungen lesen und annehmen, Laufzeit wählen (30 Tage bis ein Jahr).
3. Den Schlüssel kopieren. Er wird nur einmal angezeigt.
4. In RØK **Profil → Verbindungen → Garmin Connect → verbinden**, einsetzen, **Verbinden**.

Der Schlüssel liegt danach verschlüsselt in deinem Supabase-Projekt. RØK gleicht beim Öffnen ab, höchstens alle 15 Minuten. Läuft der Schlüssel ab, meldet die App das.

Dieser Zugang ist nur für private Nutzung und nur zum Lesen. **Geplante Trainings auf die Uhr schicken geht damit nicht.** Das erlaubt Garmin nur über die Training API im Partnerprogramm.

### Garmin-Partnerprogramm (nur wenn du RØK für andere betreibst)
Die Funktion `garmin-partner` ist für die Activity API mit OAuth 2.0 und Push vorbereitet. Aktiv wird sie nach Garmins Freigabe:
1. Zugang beantragen: <https://developer.garmin.com/gc-developer-program/overview/>
2. `GARMIN_CLIENT_ID`, `GARMIN_CLIENT_SECRET` und ein selbst gewähltes `GARMIN_PUSH_SECRET` als Secrets setzen.
3. Im Garmin-Portal als Redirect-URL `https://enbefixlrmccsfiikbth.supabase.co/functions/v1/garmin-partner` und als Push-Adresse für Activities und Deregistrations dieselbe Adresse mit `?push=DEIN_PUSH_SECRET` eintragen.

---

## 3. Strava

Seit Juni 2026 verlangt Strava für eigene Zugänge ein aktives Strava-Abo.

1. <https://www.strava.com/settings/api> öffnen und eine Anwendung anlegen. Name: `RØK`, Website: `https://steinacher-designs.github.io/roek/`.
2. **Authorization Callback Domain**: `enbefixlrmccsfiikbth.supabase.co` (ohne https, ohne Pfad).
3. <https://supabase.com/dashboard/project/enbefixlrmccsfiikbth/functions/secrets> öffnen und zwei Werte anlegen: `STRAVA_CLIENT_ID` und `STRAVA_CLIENT_SECRET`. Beide zeigt dir Strava auf der Seite aus Schritt 1.
4. In RØK **Verbindungen → Strava → verbinden**. Die Häkchen gesetzt lassen.

Danach meldet Strava jede neue Aktivität über einen Webhook an dein Backend. RØK holt sie beim nächsten Öffnen. Im Hintergrund kann eine Web-App nichts abholen, wenn sie geschlossen ist. Den Umzug von Strava auf eine neue Adresse ab 4. Jänner 2027 macht das Backend von selbst mit.

### Was Strava vorschreibt und wie RØK das umsetzt
Grundlage: [API Agreement](https://www.strava.com/legal/api) und [API Policy](https://www.strava.com/legal/api_policy), Stand 1. Juni 2026.
- **Höchstens sieben Tage speichern:** RØK lädt Strava-Daten vorher neu. Warst du länger nicht online, verschwinden sie und kommen beim nächsten Abgleich zurück.
- **Nur für dich sichtbar:** In geteilten Bildern und Videos fehlen Strava-Einheiten.
- **Nicht weiter speichern:** Sie kommen nicht in Cloud, Sicherung oder Tabellen und zählen nicht für Auszeichnungen.
- **Löschen:** Beim Trennen oder wenn du den Zugriff bei Strava entziehst, entfernt RØK alles von Strava.
- **Keine KI-Dienste:** RØK rechnet alles auf dem Gerät und gibt Strava-Daten an niemanden weiter.
- **Offener Punkt:** Abschnitt 5.4 verbietet, Strava-Daten mit „other customer data“ zu kombinieren. Ob deine eigene Wochensumme in deiner eigenen App darunterfällt, ist nicht eindeutig. Wer sicher gehen will, nutzt Garmin direkt.

---

## 4. Trainingsbuch-Scanner

Braucht keine Zugangsdaten. Die Erkennung läuft vollständig auf dem Gerät, Bilder werden nie übertragen.

| Erkennung | Beim ersten Mal | Eignung |
|---|---|---|
| Gedruckte Seiten | nichts, die Dateien liegen in der App | Tabellen und Druckschrift |
| Handschrift | rund 65 MB laden, danach offline | klare Handschrift, pro Zeile eine bis mehrere Sekunden |

Alle erkannten Werte prüfst und korrigierst du vor dem Übernehmen von Hand.

---

## Wenn etwas nicht klappt

| Meldung | Lösung |
|---|---|
| Diese Verbindung ist gerade nicht verfügbar | **Actions → Backend einrichten** noch einmal starten |
| Der Abgleich ist gerade nicht verfügbar | **Actions → Backend einrichten** noch einmal starten |
| Keine Verbindung | `APP_URL` muss zur Adresse passen, unter der du die App öffnest |
| Strava: Anfrage abgelaufen | Erneut verbinden, der Vorgang gilt zehn Minuten |
