# Zugangsdaten einrichten

Krafttraining, Warm-up, Plan, Analyse, Rückblicke, Dateiimport, Apple-Export und Scanner funktionieren ohne Zugangsdaten. Garmin und Strava setzen ein Konto in RØK voraus.

| Dienst | Zweck | Kosten | Voraussetzung |
|---|---|---|---|
| Server | Sicherung, Abgleich, gemeinsame Funktionen, Garmin und Strava | kostenloser Tarif | Konto in der App |
| Garmin | Aktivitäten, Schlaf, HRV, Ruhepuls, Schritte | nach aktuellen Berichten kostenlos | persönlicher Schlüssel |
| Strava | Aktivitäten lesen, Krafttrainings senden | Strava-Abo | Client-ID, Client-Secret |
| Apple Health | Dateiimport | kostenlos | siehe [APPLE-HEALTH.md](APPLE-HEALTH.md) |

Mit einer Garmin-Uhr ist die direkte Verbindung zu Garmin sinnvoller als der Umweg über Strava: Die Daten bleiben dauerhaft erhalten und dürfen in geteilten Rückblicken erscheinen. Beide Verbindungen lassen sich gleichzeitig nutzen, doppelte Einheiten erkennt RØK.

## 1. Server und Konto

Das Supabase-Projekt **roek** (Frankfurt, kostenloser Tarif) ist eingerichtet und in der App hinterlegt.

**Konto anlegen:** Profil → Verbindungen → Anmelden → Neues Konto, mit E-Mail und einem Passwort ab 8 Zeichen. Die Anmeldung erfolgt sofort. Vorhandene Daten werden mit dem Konto zusammengeführt. Der vorherige Stand liegt unter Profil → Sichern, Export und Löschen → Stand vor der ersten Anmeldung.

Eine Bestätigungsmail entfällt, weil der kostenlose Maildienst von Supabase nur an Adressen des eigenen Supabase-Teams zustellt. Konten legt deshalb die Funktion `signup` an, mit einer Obergrenze pro Stunde.

Empfohlene Einstellungen:
- **Passwort zurücksetzen:** Unter <https://supabase.com/dashboard/project/enbefixlrmccsfiikbth/auth/url-configuration> als **Site URL** `https://steinacher-designs.github.io/roek/` eintragen. Für Adressen außerhalb des Supabase-Teams ist zusätzlich ein eigener Mailversand (SMTP) nötig.
- **Registrierung schließen:** Unter <https://supabase.com/dashboard/project/enbefixlrmccsfiikbth/auth/providers> **Allow new users to sign up** ausschalten, sobald alle gewünschten Konten bestehen, auch die der Partner für DUO und BATTLE. Andernfalls kann jede Person mit Zugriff auf die App ein Konto anlegen. Einblick in fremde Daten entsteht dadurch nicht.

### DUO, BATTLE und FOR YOU
1. Beide Personen legen ein Konto in RØK an.
2. Beide aktivieren die gewünschten Funktionen unter **Profil → Erweiterungen**.
3. Eine Person öffnet auf der Startseite das Symbol oben, wählt **Person einladen** und schickt den Code.
4. Die andere Person gibt den Code ein, auf dem iPhone in der installierten App statt in Safari.
5. Die erste Person bestätigt. Beide legen ihre Freigaben fest.

Mitteilungen auf dem Sperrbildschirm sind freiwillig. Auf dem iPhone setzen sie voraus, dass RØK auf dem Home-Bildschirm liegt.

### Verwaltung
Der erste Zugang wird einmalig im SQL-Editor vergeben, siehe [VERWALTUNG.md](VERWALTUNG.md).

### Anderes Supabase-Projekt
Adresse und öffentlicher Schlüssel stehen in `.env.production`. Für ein anderes Projekt beide Werte ersetzen und in GitHub die Secrets `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD` und `SUPABASE_PROJECT_ID` anlegen. **Actions → Backend einrichten** richtet Datenbank, Umgebungswerte und Funktionen ein.

Der **Secret Key** gehört nicht in die App. RØK lehnt ihn ab.

Supabase kann kostenlose Projekte nach längerer Inaktivität pausieren. Daten auf dem Gerät sind davon nicht betroffen.

## 2. Garmin

Garmin bietet einen persönlichen Zugang für die eigenen Daten.

1. <https://connect.garmin.com/app/settings/personalApiToken> im Browser öffnen und anmelden.
2. **Create Key** wählen, Bedingungen lesen und annehmen, Laufzeit festlegen (30 Tage bis ein Jahr).
3. Den Schlüssel kopieren. Er wird nur einmal angezeigt.
4. In RØK **Profil → Verbindungen → Garmin Connect → verbinden** öffnen, einsetzen, **Verbinden**.

Der Schlüssel liegt danach verschlüsselt im Supabase-Projekt. Abgeglichen wird beim Öffnen, höchstens alle 15 Minuten. Läuft der Schlüssel ab, meldet die App das.

Der Zugang ist nur für private Nutzung und nur zum Lesen. Geplante Trainings an die Uhr zu senden erlaubt Garmin nur über die Training API im Partnerprogramm.

### Garmin-Partnerprogramm
Für den Betrieb mit mehreren Nutzern ist die Funktion `garmin-partner` vorbereitet (Activity API, OAuth 2.0, Push). Nach der Freigabe durch Garmin:
1. Zugang beantragen: <https://developer.garmin.com/gc-developer-program/overview/>
2. `GARMIN_CLIENT_ID`, `GARMIN_CLIENT_SECRET` und ein selbst gewähltes `GARMIN_PUSH_SECRET` als Secrets setzen.
3. Im Garmin-Portal als Redirect-URL `https://enbefixlrmccsfiikbth.supabase.co/functions/v1/garmin-partner` eintragen, als Push-Adresse für Activities, Sleeps, Dailies, HRV, Stress Details und Deregistrations dieselbe Adresse mit `?push=PUSH_SECRET`.

Mit hinterlegten Zugangsdaten verbindet die App Garmin per Anmeldung, der persönliche Schlüssel entfällt.

## 3. Strava

Seit Juni 2026 verlangt Strava für eigene Zugänge ein aktives Strava-Abo.

1. <https://www.strava.com/settings/api> öffnen und eine Anwendung anlegen. Name: `RØK`, Website: `https://steinacher-designs.github.io/roek/`.
2. **Authorization Callback Domain**: `enbefixlrmccsfiikbth.supabase.co` (ohne https, ohne Pfad).
3. Unter <https://supabase.com/dashboard/project/enbefixlrmccsfiikbth/functions/secrets> die Werte `STRAVA_CLIENT_ID` und `STRAVA_CLIENT_SECRET` anlegen. Beide stehen auf der Seite aus Schritt 1.
4. In RØK **Verbindungen → Strava → verbinden**. Die Häkchen gesetzt lassen.

Strava meldet neue Aktivitäten über einen Webhook an das Backend. RØK übernimmt sie beim nächsten Öffnen. Die neue API-Adresse ab 4. Jänner 2027 ist berücksichtigt.

### Vorgaben von Strava
Grundlage: [API Agreement](https://www.strava.com/legal/api) und [API Policy](https://www.strava.com/legal/api_policy), Stand 1. Juni 2026.
- **Speicherdauer:** Strava-Daten bleiben höchstens sieben Tage und werden vorher neu geladen. Nach längerer Zeit ohne Verbindung verschwinden sie bis zum nächsten Abgleich.
- **Sichtbarkeit:** In geteilten Bildern und Videos fehlen Strava-Einheiten.
- **Weitergabe:** Strava-Daten kommen nicht in Cloud, Sicherung oder Tabellen, zählen nicht für Auszeichnungen und werden nicht an Dritte übermittelt.
- **Löschung:** Beim Trennen oder nach Entzug des Zugriffs entfernt RØK alle Strava-Daten.
- **Offener Punkt:** Abschnitt 5.4 untersagt, Strava-Daten mit „other customer data“ zu kombinieren. Ob die eigene Wochensumme darunterfällt, ist nicht eindeutig.

## 4. Trainingsbuch-Scanner

Benötigt keine Zugangsdaten. Die Erkennung läuft auf dem Gerät, Bilder werden nicht übertragen.

| Erkennung | Beim ersten Mal | Eignung |
|---|---|---|
| Gedruckte Seiten | in der App enthalten | Tabellen und Druckschrift |
| Handschrift | rund 65 MB laden, danach offline | klare Handschrift, je Zeile eine bis mehrere Sekunden |

## Fehlerbehebung

| Meldung | Lösung |
|---|---|
| Diese Verbindung ist gerade nicht verfügbar | **Actions → Backend einrichten** erneut starten |
| Der Abgleich ist gerade nicht verfügbar | **Actions → Backend einrichten** erneut starten |
| Keine Verbindung | `APP_URL` muss zur Adresse passen, unter der die App geöffnet wird |
| Strava: Anfrage abgelaufen | Erneut verbinden, der Vorgang gilt zehn Minuten |
