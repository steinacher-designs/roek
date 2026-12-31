import { Apple, BellRing, BookOpen, Brush, Cable, ChefHat, ChartNoAxesColumn, CircleUserRound, Dumbbell, Flame, Gauge, HeartHandshake, Hourglass, MessageSquareText, RefreshCw, Rocket, ScanLine, Scale, ShieldCheck, Sparkles, Swords, Trophy, Watch, Wrench, type LucideIcon } from 'lucide-react'
import type { FlagKey } from './lib/remote'

/* Zentrale Liste aller Versionen, die neueste zuerst. Grundlage für die Anzeige „Was ist neu?“ und den Versionsverlauf.
   Der oberste Eintrag gehört zur Version in package.json oder zur letzten davor, wenn QUIET in lib/news.ts gesetzt ist. Das prüft tests/news.test.ts. Aufbau: docs/TECHNIK.md. */
export type Ext = 'duo' | 'battle' | 'foryou' | 'adapt' | 'fuel' | 'studio' | 'combat' | 'band'
export interface Feature {
  icon: LucideIcon; title: string; text: string
  /** Ziel von „Ausprobieren“. Bei Erweiterungen führt off zur Seite mit dem Schalter, eingeschaltet wird nie von selbst. */
  to?: { on: string; off?: string; ext?: Ext; flag?: FlagKey }
  /** Bilder der echten Oberfläche aus public/news, die ineinander übergehen */
  shots?: string[]
}
export interface Release { v: string; /** Tag der Veröffentlichung */ date: string; neu?: Feature[]; /** Verbesserungen */ better?: string[]; /** Fehlerbehebungen */ fixed?: string[] }

const ext = (e: Ext, on: string, off: string): Feature['to'] => ({ on, off, ext: e, flag: e })
const SHARED = '/einstellungen/erweiterungen'

export const RELEASES: Release[] = [
  { v: '2.11.1', date: '2026-12-31',
    better: ['Das RØK Band zeigt alles Wichtige auf einer Seite: Regeneration, Belastung und Schlaf.', 'Mehr zu einem Wert öffnet sich mit einem Tipp und ohne die Seite zu verlassen.', 'Das Armband richtest du in drei Schritten ein, danach kommen die Werte von selbst.', 'Alles Technische liegt gesammelt in den Geräteeinstellungen.'] },
  { v: '2.11.0', date: '2026-12-31',
    neu: [
      { icon: Watch, title: 'RØK Band', text: 'Regeneration, Belastung und Schlaf auf einen Blick. Zum Einschalten brauchst du den PIN von der Verpackung deines Armbands.', to: ext('band', '/band', '/band/einstellungen'), shots: ['band-1', 'band-2', 'band-3'] },
      { icon: Flame, title: 'Kalorienverbrauch', text: 'Geschätzt für jedes Training und den ganzen Tag, auch ohne Uhr. Auf Wunsch neben deinen gegessenen Kalorien in FUEL.', to: { on: '/verbrauch/einstellungen', flag: 'energy' }, shots: ['kalorien-1', 'kalorien-2'] }],
    better: ['Kommen Schritte oder Schlaf von mehreren Geräten, zählt RØK jeden Tag nur einmal und zeigt die Quelle.', 'Der Check-in nennt, woher dein Schlafwert stammt.', 'Der Rückblick zeigt auf Wunsch auch Erholung, Belastung und Verbrauch.'] },
  { v: '2.10.0', date: '2026-12-27',
    neu: [{ icon: Sparkles, title: 'Neuerungen im Überblick', text: 'Nach jedem Update siehst du kurz, was dazugekommen ist. Alle Versionen findest du unter Über RØK.', to: { on: '/einstellungen/neuerungen' } }],
    better: ['Version, Updates und Versionsverlauf liegen gemeinsam unter Über RØK.'] },
  { v: '2.9.21', date: '2026-12-27',
    neu: [{ icon: Swords, title: 'RØK COMBAT', text: 'Dein Technikbuch für BJJ, Judo und andere Kampfsportarten, mit Videos, Notizen und Abläufen als Karte.', to: ext('combat', '/combat', '/combat/einstellungen'), shots: ['combat-1', 'combat-2', 'combat-3'] }] },
  { v: '2.8.20', date: '2026-12-27',
    neu: [{ icon: Brush, title: 'RØK STUDIO', text: 'Trainingsprogramme starten und anpassen, eigene Cover gestalten und Sammlungen anlegen.', to: ext('studio', '/studio', '/studio/einstellungen'), shots: ['studio-1', 'studio-2', 'studio-3'] }] },
  { v: '2.7.19', date: '2026-12-27',
    neu: [{ icon: ShieldCheck, title: 'Datenschutz in deiner Hand', text: 'Du entscheidest einzeln, was RØK auswerten darf, und kannst jede Zustimmung widerrufen.', to: { on: '/einstellungen/datenschutz' } }] },
  { v: '2.6.18', date: '2026-12-26',
    neu: [
      { icon: Apple, title: 'RØK FUEL', text: 'Essen eintragen, Barcodes scannen, Rezepte finden und die Woche planen.', to: ext('fuel', '/fuel', '/fuel/einstellungen') },
      { icon: ChefHat, title: 'Gemeinsam kochen', text: 'Mit deinem Duo-Partner Schritt für Schritt dasselbe Rezept kochen.' }],
    better: ['Mahlzeiten im Wochenplan lassen sich seitlich wischen.', 'Gemeinsames Kochen startet ohne Wartezeit.'] },
  { v: '2.5.14', date: '2026-12-26',
    neu: [{ icon: Gauge, title: 'RØK ADAPT', text: 'Schätzt aus Schlaf, Belastung und Erholung, wie bereit du bist, und schlägt Anpassungen vor.', to: ext('adapt', '/adapt', '/adapt/einstellungen') }] },
  { v: '2.4.12', date: '2026-12-26',
    neu: [{ icon: MessageSquareText, title: 'Feedback und Nachrichten', text: 'Schreib uns direkt aus der App. Antworten und Neuigkeiten kommen in dein Postfach.', to: { on: '/feedback' } }] },
  { v: '2.3.11', date: '2026-12-26',
    neu: [
      { icon: HeartHandshake, title: 'Duo', text: 'Mit einer Person verbinden, gemeinsam trainieren und Ziele teilen.', to: ext('duo', '/duo', SHARED) },
      { icon: Trophy, title: 'Battle', text: 'Faire Duelle, gewertet nach eurem eigenen Ausgangswert.', to: ext('battle', '/duo', SHARED) },
      { icon: BellRing, title: 'For you.', text: 'Nachrichten, die erst im richtigen Moment aufgehen.', to: ext('foryou', '/duo', SHARED) },
      { icon: Hourglass, title: 'Fortschrittsfotos und leichte Woche', text: 'Fotos bleiben auf deinem Gerät. Eine leichte Woche senkt die Belastung für einige Tage.' }],
    better: ['Trainingsvorlagen lassen sich teilen.', 'Die Handschrifterkennung im Scanner braucht weniger Speicher.'], fixed: ['Absturz beim abwechselnden Training behoben.'] },
  { v: '2.2.8', date: '2026-12-25',
    neu: [
      { icon: CircleUserRound, title: 'Konto und Profilbild', text: 'Konto direkt in der App anlegen und ein Foto, Motiv oder Monogramm wählen.', to: { on: '/einstellungen/person' } },
      { icon: Scale, title: 'kg und lb je Übung', text: 'Jede Übung merkt sich ihre eigene Einheit.' },
      { icon: Flame, title: 'Eigene Aufwärmübungen', text: 'Ergänze dein Aufwärmprogramm um eigene Übungen.' }],
    better: ['Zahlenfeld für zwei Daumen und flüssigere Bedienung.', 'Neue Startanimation, abschaltbar unter Darstellung.', 'Übungen lassen sich überall gleich suchen.'], fixed: ['Auswahlreihen verschieben sich nur noch seitlich.'] },
  { v: '2.1.6', date: '2026-12-25',
    neu: [{ icon: RefreshCw, title: 'Updates von selbst', text: 'Neue Versionen lädt RØK im Hintergrund und übernimmt sie beim nächsten Start.', to: { on: '/einstellungen/updates' } }],
    better: ['Persönliche Begrüßung, einfachere Ersteinrichtung und weichere Bewegungen.'], fixed: ['Updates werden auch auf langsamen Geräten zuverlässig übernommen.'] },
  { v: '2.0.3', date: '2026-12-25',
    neu: [
      { icon: Dumbbell, title: 'Neues Training', text: 'Satz für Satz eintragen, Übungen tauschen, Pausen und Vorschläge im Blick.', to: { on: '/training' } },
      { icon: ChartNoAxesColumn, title: 'Training Wrapped', text: 'Persönliche Rückblicke auf deine Monate und dein Jahr.', to: { on: '/analyse' } },
      { icon: Cable, title: 'Verbindungen', text: 'Aktivitäten von Strava und Garmin übernehmen und Dateien aus Apple Health lesen.', to: { on: '/verbindungen' } }],
    better: ['Aufwärmprogramme, Cool-down und Mobility.', 'Der Scanner liest Trainingspläne nur auf deinem Gerät.'] },
  { v: '1.0.2', date: '2026-12-24',
    neu: [
      { icon: BookOpen, title: 'Dein Trainingsbuch', text: 'Kraft und Ausdauer festhalten, offline und privat.' },
      { icon: ScanLine, title: 'Scanner', text: 'Trainingspläne fotografieren und übernehmen.' },
      { icon: Rocket, title: 'Wochenplan und Analyse', text: 'Einheiten planen und Fortschritte verfolgen.' }] },
]
/** Symbol für die Sammelzeile */
export const MORE = Wrench
