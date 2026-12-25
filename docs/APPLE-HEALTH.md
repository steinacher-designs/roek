# Apple Health und Apple Watch

Eine Web-App darf nicht auf HealthKit zugreifen. Das ist eine Vorgabe von Apple und lässt sich nicht umgehen.

## Was heute schon geht
**Profil → Verbindungen → Apple Health**: Den Export aus der Health-App auswählen. RØK liest ihn auf dem Gerät und übernimmt Schlaf, Ruhepuls, HRV, Schritte, aktive Energie und Trainings der letzten 400 Tage. Ein neuer Export ergänzt nur, was fehlt.

## Was vorbereitet ist
- `src/lib/health.ts` beschreibt die Schnittstelle `HealthBridge`. Stellt eine iPhone-App sie als `window.RoekHealth` bereit, erscheint in den Verbindungen von selbst **Direkt verbinden**.
- `native/ios/RoekHealth.swift` füllt diese Schnittstelle mit HealthKit. Die Datei ist geschrieben, aber noch auf keinem Gerät geprüft.

## Was für die iPhone-App noch fehlt
1. Ein Mac mit Xcode und das Apple Developer Program (99 USD im Jahr).
2. Ein neues iOS-Projekt (ab iOS 17) mit einer `WKWebView`, die RØK lädt. `RoekHealth().install(in: configuration)` vor dem Laden aufrufen und das Objekt behalten.
3. In Xcode die Fähigkeit **HealthKit** einschalten und in der `Info.plist` `NSHealthShareUsageDescription` mit einem verständlichen Grund eintragen.
4. Auf einem echten iPhone mit Apple Watch testen, dann über TestFlight oder den App Store verteilen. Apple prüft Health-Apps genauer, unter anderem auf eine Datenschutzerklärung.

Die Web-App bleibt davon unabhängig und funktioniert weiter wie bisher.
