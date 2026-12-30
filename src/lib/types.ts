import type { Avatar } from './avatar'
import type { CombatCfg } from '../combat/model'
import type { StudioCfg } from '../studio/model'
export type SetType = 'W' | 'A' | 'D' | 'F' | 'B'
export type Kind = 'weight' | 'bw' | 'bwplus' | 'assist' | 'time' | 'distance'
export type Sport = 'strength' | 'run' | 'ride' | 'other'
export type Rounding = 'nearest' | 'up' | 'down'
export type RefSource = 'manual' | 'rm1' | 'e1rm' | 'max' | 'planned'

export interface Row { id: string; updatedAt?: number }

export interface WarmupStep { pct: number; reps: number; rest: number }
export interface WarmupConfig {
  enabled: boolean
  steps: WarmupStep[]
  /** Gewicht automatisch auf einstellbare Schritte runden */
  round: boolean
  /** Offene Aufwärmsätze neu berechnen, wenn sich das Bezugsgewicht ändert */
  auto: boolean
}
export interface WarmupTemplate extends Row { name: string; steps: WarmupStep[]; builtin?: boolean }
export interface PercentTemplate extends Row { name: string; pcts: number[] }

export interface Progression { enabled: boolean; repMin: number; repMax: number; sets: number; step: number }

export interface Exercise extends Row {
  de: string; en: string
  primary: string; secondary: string[]
  equipment: string
  kind: Kind
  unilateral: boolean
  desc: string
  custom?: boolean; fav?: boolean; archived?: boolean
  notes?: string
  /** Geräteeinstellungen, z. B. Sitzposition 4 */
  setup?: { k: string; v: string }[]
  step?: number | null
  rest?: number | null
  bar?: number | null
  /** Eigene Gewichtseinheit, zuletzt verwendet. Leer: Einstellung im Profil */
  unit?: 'kg' | 'lb' | null
  showPct?: boolean | null
  refManual?: number | null
  refSource?: RefSource
  planned?: number | null
  warmup?: WarmupConfig
  prog?: Progression
}

export interface TemplateSet { id: string; type: SetType; repMin?: number | null; repMax?: number | null; weight?: number | null; pct?: number | null; rest?: number | null; time?: number | null; dist?: number | null }
export interface TemplateItem { id: string; exerciseId: string; sets: TemplateSet[]; superset?: string | null; note?: string; rest?: number | null }
export interface EnduranceTarget {
  km?: number | null; min?: number | null
  /** Sekunden je Kilometer */
  pace?: number | null; intensity?: string | null
  intervals?: { warm: number; reps: number; work: number; rest: number; cool: number } | null
}
/* ---------- Aufwärmprogramme, Cool-down, Mobility ---------- */
export type MoveCat = 'Cardio' | 'Mobilisation' | 'Dynamisches Dehnen' | 'Aktivierung' | 'Dehnen'
export interface OwnMove {
  id: string; name: string; cat: MoveCat; mode: 'time' | 'reps' | 'dist'; amount: number; side?: boolean; how: string
  rounds?: number; rest?: number | null; note?: string
  /** Letzte Änderung und Löschvermerk, damit sich mehrere Geräte ergänzen */
  at?: number; gone?: boolean
}
export interface RoutineStep {
  id: string; move?: string | null; name: string; cat: MoveCat
  mode: 'time' | 'reps' | 'dist'; sec?: number | null; reps?: number | null; dist?: number | null
  /** Vorgabe gilt je Seite */
  side: boolean; rounds: number; rest?: number | null
  speed?: number | null; level?: number | null; intensity?: string | null
  gear?: string | null; note?: string; how?: string | null
}
/** Laufender geführter Abschnitt. Gerechnet wird aus Zeitstempeln. */
export interface Flow { role: 'warm' | 'cool' | 'mob'; id: string; name: string; steps: RoutineStep[]; i: number; startedAt: number; endsAt: number | null; left: number | null; total?: number; fired?: boolean; done: number; skipped: number; paused0?: number }
export interface RoutineLog { id: string; name: string; sec: number; done: number; total: number }
export interface Template extends Row {
  /** Gesetzt bei Aufwärm-, Cool-down- und Mobility-Routinen */
  role?: 'warm' | 'cool' | 'mob'; steps?: RoutineStep[]
  /** Zugewiesene Routinen */
  warmId?: string | null; coolId?: string | null
  name: string; color: string; sport: Sport; desc: string
  muscles: string[]; items: TemplateItem[]
  endurance?: EnduranceTarget
  archived?: boolean; order: number; notes?: string
}

export interface WSet {
  id: string; type: SetType
  weight?: number | null; reps?: number | null; time?: number | null; dist?: number | null
  done: boolean; doneAt?: number | null
  /** Prozentwert und Bezugsgewicht zum Zeitpunkt der Eingabe */
  pct?: number | null; ref?: number | null
  /** true: Gewicht stammt aus der Berechnung und darf neu berechnet werden */
  auto?: boolean
  /** true: vorgeschlagener Wert, noch nicht bestätigt */
  suggested?: boolean
  rest?: number | null; restActual?: number | null
  repMin?: number | null; repMax?: number | null
  note?: string
  /** Geschätzte Wiederholungen, die noch möglich gewesen wären. Freiwillig. */
  rir?: number | null
}
export interface SessionExercise {
  id: string; exerciseId: string
  name: string; kind: Kind; unilateral: boolean; primary: string; secondary: string[]; equipment: string
  sets: WSet[]; superset?: string | null; note?: string; rest?: number | null
  ghostId?: string | null
  /** Muskel, der durch frühere Übungen schon warm ist. Dann genügt ein kurzer Aufwärmsatz. */
  warmed?: string | null
}
export interface RestTimer { total: number; endsAt: number; startedAt: number; pausedLeft?: number | null; exId: string; setId: string; fired?: boolean }
export interface Lap { at: number }
export interface Session extends Row {
  status: 'active' | 'done'
  sport: Sport
  templateId?: string | null; planId?: string | null
  name: string; color: string
  startedAt: number; endedAt?: number | null
  pausedAt?: number | null; pausedMs: number
  duration: number
  exercises: SessionExercise[]
  notes?: string; rating?: number | null
  locationId?: string | null; bodyWeight?: number | null
  rest?: RestTimer | null
  /** Aktive Kalorien, beim Speichern festgehalten */
  energy?: { kcal: number; src: 'est' | 'hr' | 'watch' | 'own' } | null
  focus?: string | null
  /** Geführter Abschnitt vor oder nach dem Krafttraining */
  flow?: Flow | null; warm?: RoutineLog | null; cool?: RoutineLog | null; coolId?: string | null
  laps?: Lap[]; endurance?: EnduranceTarget
  source: 'app' | 'manual' | 'scan' | 'csv'
  /** Auf diese Dauer in Minuten gekürzt */
  shortened?: number | null
  /** Zusatzwerte der Uhr. Sätze und Gewichte bleiben davon unberührt. */
  watch?: { source: string; externalId: string; avgHr?: number | null; maxHr?: number | null; kcal?: number | null; /** Puls je 30 Sekunden vom RØK Band, 0 = nicht messbar */ hr?: number[] } | null
  /** Kennung nach dem Senden an Strava, verhindert den Rückimport */
  stravaId?: string | null
  /** Gemeinsames Training mit dem Duo */
  live?: { id: string; name: string; host: boolean; alternate: boolean } | null
  /** In einer leichten Woche aufgezeichnet */
  deload?: boolean
  /** An den Tag angepasst. Entlastete Einheiten zählen nicht als Ausgangspunkt für Steigerungen. */
  adapt?: { id: string; score: number | null; ease: boolean } | null
}

export interface Activity extends Row {
  sport: Sport; name: string; startedAt: number; day: string
  distance?: number | null; duration: number; moving?: number | null
  avgSpeed?: number | null; maxSpeed?: number | null
  avgHr?: number | null; maxHr?: number | null; hrZones?: number[] | null; /** Puls nachträglich vom Armband zugeordnet */ hrSrc?: 'band' | null
  elevation?: number | null; watts?: number | null; maxWatts?: number | null; cadence?: number | null; kcal?: number | null
  laps?: { distance: number; duration: number; avgHr?: number | null }[]
  splits?: { distance: number; duration: number }[]
  /** Beste Zeiten über Standarddistanzen (Meter → Sekunden), aus der GPS-Spur */
  best?: Record<string, number>
  source: 'manual' | 'live' | 'file' | 'strava' | 'garmin' | 'apple'
  externalId?: string | null
  planId?: string | null; templateId?: string | null
  notes?: string; rating?: number | null; hasTrack?: boolean
  /** Genauere Sportart, wenn weder Laufen noch Radfahren, z. B. Wandern */
  kind?: string | null
  /** Zuletzt beim Anbieter gesehen. Strava-Daten verfallen sieben Tage danach. */
  seenAt?: number
  /** Möglicherweise dieselbe Aktivität wie diese. Entscheidet der Nutzer. */
  maybe?: string | null
  stravaId?: string | null
  /** Kennungen derselben Einheit bei anderen Anbietern, etwa garmin:123 */
  ext?: string[]
}
export interface TrackPoint { t: number; lat?: number; lon?: number; ele?: number; hr?: number; d?: number; w?: number; c?: number }
export interface Track extends Row { points: TrackPoint[] }

export interface PlanEntry extends Row {
  date: string; order: number
  templateId?: string | null; name: string; color: string; sport: Sport
  rest?: boolean; skipped?: boolean
  movedFrom?: string | null
  recurringId?: string | null
  sessionId?: string | null; activityId?: string | null
  /** Eigene Vorgaben für Ausdauer ohne Vorlage */
  endurance?: EnduranceTarget
}
export interface Recurring extends Row {
  weekday: number; templateId?: string | null; name: string; color: string; sport: Sport; rest?: boolean; endurance?: EnduranceTarget
  from: string; until?: string | null; every: number
}
export interface WeekGoal extends Row { units?: number | null; strength?: number | null; endurance?: number | null; km?: number | null; minutes?: number | null }
export interface Break extends Row { from: string; to: string; reason: string }

export type BenchType = 'weight' | 'reps' | 'time' | 'distance' | 'totalDistance' | 'sessions' | 'perWeek'
export interface Benchmark extends Row {
  type: BenchType; name: string
  exerciseId?: string | null; sport?: Sport | null
  start: number; interval?: number | null; target: number
  minReps: number; includeWarmup: boolean
  /** Distanz in Metern bei Zeitzielen */
  distance?: number | null
  recurring: boolean; createdAt: number
}
export interface Award extends Row {
  key: string; name: string; detail: string; value: string; symbol: string
  serial: number; date: number; sessionId?: string | null; pr?: string | null; benchmarkId?: string | null
}
export interface BodyEntry extends Row { key: string; date: string; value: number; src?: string; /** Werte aller Quellen, wenn es mehrere gibt. value und src sind die gewählte. */ all?: Record<string, number> }

export interface AdaptCfg { at: number; check: boolean; suggest: boolean; sleep: boolean; endurance: boolean; recovery: boolean; garmin: boolean; strava: boolean; remind: string | null }

export interface Location extends Row {
  name: string; equipment: string[]
  bar: number; plates: { kg: number; n: number }[]
  /** Einheit je Übung an diesem Ort, weil Geräte überall anders beschriftet sind */
  units?: Record<string, 'kg' | 'lb'>
  steps: { barbell: number; dumbbell: number; machine: number }
  setup: Record<string, string>
}
/** Bilder liegen als reine Bytes, weil Safari in manchen Fällen keine Blobs speichert. Ältere Einträge sind noch Blobs. */
export interface Media { id: string; blob: Blob | ArrayBuffer; at: number }

export interface ScanSet { type: SetType; weight: number | null; reps: number | null; pct: number | null; rest: number | null; unsure: string[]; raw?: string }
export interface ScanExercise { name: string; exerciseId: string | null; sets: ScanSet[]; note: string; unsure: string[] }
export interface ScanTraining { date: string | null; name: string; exercises: ScanExercise[]; notes: string; unsure: string[]; imported?: boolean }
export interface Scan extends Row { createdAt: number; pages: string[]; engine: 'manual' | 'tesseract' | 'trocr'; trainings: ScanTraining[]; text?: string }

export interface Appearance { bg: string; brightness: number; blur: number; glass: number; accent: string; sat: number }
export interface Settings extends Row {
  onboarded: boolean
  name: string; height: number | null
  goal: string; experience: string
  daysPerWeek: number; prefDays: number[]
  sports: { strength: boolean; run: boolean; ride: boolean }
  equipment: string[]
  unit: 'kg' | 'lb'
  defaultSets: number
  rest: { W: number; A: number; H: number; D: number; F: number; B: number }
  heavyPct: number
  autoRest: boolean
  rounding: Rounding
  steps: { barbell: number; dumbbell: number; machine: number }
  showPct: boolean; overload: boolean; bwVolume: boolean
  haptics: boolean; sound: boolean; notify: boolean; wakeLock: boolean
  reminders: { on: boolean; time: string }
  locationId: string | null
  maxHr: number | null
  targetWeight: number | null
  measures: string[]
  dashboard: string[]
  appearance: Appearance
  supabaseUrl: string; supabaseKey: string
  /** Vereinfachte Eingabe und Trainingsansicht */
  rir: boolean; bigNumbers: boolean
  /** Angesehene Rückblicke, Schlüssel zu Zeitpunkt */
  recapSeen: Record<string, number>; recapSound: boolean
  /** Was auf geteilten Grafiken nicht erscheint */
  shareHide: string[]; shareFields: string[]
  stravaSend: boolean
  /** Ausdauer mit RØK selbst stoppen. Standardmäßig aus, die Uhr zeichnet auf. */
  trackEndurance: boolean
  /** Beim Ende der Zeit von selbst zur nächsten Aufwärmübung */
  flowAuto: boolean; flowSound: boolean
  /** Eigene Übungen für Aufwärmen, Mobility und Cool-down */
  moves: OwnMove[]
  ocrEngine: 'tesseract' | 'trocr'
  avatar?: Avatar
  /** Kleines Profilbild neben der Begrüßung */
  avatarHome: boolean
  /** Freiwillige Erweiterungen, standardmäßig aus */
  ext: { duo: boolean; battle: boolean; foryou: boolean; photos: boolean; adapt?: boolean; fuel?: boolean; studio?: boolean; combat?: boolean; /** RØK Band, standardmäßig aus */ band?: boolean }
  /** Kalorienverbrauch, standardmäßig aus */
  energy?: import('./energy').EnergyCfg | null
  /** Erholung, Belastung, Schlaf und Tagebuch in RØK Band */
  /** PIN des Armbands wurde einmal richtig eingegeben */ bandPin?: boolean; vital?: import('./vital').VitalCfg | null
  /** RØK COMBAT. Technikbuch für Kampfsport, standardmäßig aus. */
  combat?: CombatCfg | null
  /** RØK STUDIO. Programme, Cover und Sammlungen, standardmäßig aus. */
  /** Zuletzt vorgestellte und gelesene Version, siehe lib/news.ts */
  news?: { shown: string; read: string }
  studio?: StudioCfg | null
  /** RØK FUEL. Ernährung, Rezepte und Planung, standardmäßig aus. */
  fuel?: FuelCfg | null
  /** RØK ADAPT. Der Zeitpunkt der Einwilligung steht in at. */
  adapt?: AdaptCfg | null
  /** Leichte Woche: Zeitraum und wann zuletzt gefragt wurde */
  deload?: { from: string; to: string } | null; deloadAsked?: number
  /** Logoanimation beim Kaltstart */
  intro: boolean
}

/* ---------- RØK FUEL ---------- */
/** null bedeutet unbekannt und wird nie als Null gerechnet */
export interface Nut { kcal: number | null; p: number | null; c: number | null; f: number | null; fib: number | null; sug: number | null; sat: number | null; salt: number | null }
export interface FuelGoal { kcal: number | null; p: number | null; c: number | null; f: number | null; fib: number | null; sug: number | null; water: number | null }
export interface FuelMeal { id: string; name: string; on: boolean; time: string; main: boolean }
export type FuelPart = 'diary' | 'recipes' | 'plan' | 'train' | 'shop' | 'prep' | 'duo' | 'after'
export type Diet = 'all' | 'nopork' | 'pesc' | 'veg' | 'vegan'
export interface FuelPrefs {
  at: number; diet: Diet; allergens: string[]; /** Auch mögliche und unklare Angaben ausschließen */ strict: boolean
  no: string[]; like: string[]; cuisines: string[]; budget: number | null; maxMin: number | null; perDay: number; equip: string[]; level: number; prep: boolean; persons: number; variety: 1 | 2 | 3; dorm: boolean
}
export interface FuelCfg {
  at: number; parts: Record<FuelPart, boolean>; goals: { from: string; train: FuelGoal; rest: FuelGoal | null }[]; auto: boolean
  show: { fib: boolean; sug: boolean; water: boolean }; glass: number; meals: FuelMeal[]; home: 'top' | 'mid' | 'end' | 'off'
  wrapped: boolean; insights: boolean; active: boolean; /** Gegessen und verbraucht gegenüberstellen */ balance?: boolean; /** Tagesziel um Training erhöhen, nur auf ausdrücklichen Wunsch */ burn?: boolean; prefs: FuelPrefs; fav: string[]; hide: string[]; prices: Record<string, number>; trainAt: string
}
export interface FoodUnit { name: string; g: number }
export interface Food extends Row {
  name: string; brand?: string; per: 'g' | 'ml'; n: Nut; units: FoodUnit[]; code?: string | null; source: 'bls' | 'off' | 'own'
  /** Angaben von dir bestätigt */ checked?: boolean; allergens?: string[]; allergensKnown?: boolean
  fav?: boolean; used: number; last: number; lastUse?: { amount: number; unit: string } | null
}
export interface FoodLog extends Row {
  day: string; meal: string; order: number; kind: 'food' | 'quick' | 'recipe' | 'free'; ref?: string | null; name: string; brand?: string
  amount: number; unit: string; g: number | null; per?: 'g' | 'ml'
  /** Nährwerte je bg Gramm. Bei der Schnelleingabe gelten sie für den ganzen Eintrag. */
  b: Nut; bg: number | null
  /** Geplant, noch nicht gegessen */ plan?: boolean; fix?: boolean; auto?: boolean; units?: FoodUnit[]; at: number
}
export interface FoodDay extends Row { water: number; state?: 'done' | 'open' | null; trainAt?: string | null; note?: string }
export interface OwnIng { name: string; ref?: string | null; key?: string | null; amount: number; unit: string; g: number; per: 'g' | 'ml'; b: Nut; units?: FoodUnit[]; allergens?: string[]; allergensKnown?: boolean }
export interface OwnRecipe extends Row { name: string; portions: number; /** Gesamtgewicht nach dem Kochen */ weight: number | null; min: number; slots: string; steps: string[]; ings: OwnIng[]; photo?: string | null; quick?: boolean; notes?: string; kind?: 'recipe' | 'meal' }
export interface PantryItem extends Row { name: string; key?: string | null; g: number | null; per: 'g' | 'ml'; opened?: boolean; best?: string | null; code?: string | null; at: number }
export interface ShopItem extends Row { name: string; key?: string | null; g: number | null; per: 'g' | 'ml'; text?: string; aisle: string; done: boolean; auto?: boolean; /** Von Hand geänderte Menge bleibt */ own?: boolean; at: number }
export interface MealPlanSaved extends Row { name: string; days: { meal: string; kind: FoodLog['kind']; ref?: string | null; name: string; amount: number; unit: string; g: number | null; b: Nut; bg: number | null }[][]; at: number }
