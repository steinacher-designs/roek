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
  intervals?: { warm: number; reps: number; work: number; rest: number; cool: number } | null
}
export interface Template extends Row {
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
}
export interface SessionExercise {
  id: string; exerciseId: string
  name: string; kind: Kind; unilateral: boolean; primary: string; secondary: string[]; equipment: string
  sets: WSet[]; superset?: string | null; note?: string; rest?: number | null
  ghostId?: string | null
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
  focus?: string | null
  laps?: Lap[]; endurance?: EnduranceTarget
  source: 'app' | 'manual' | 'scan' | 'csv'
}

export interface Activity extends Row {
  sport: Sport; name: string; startedAt: number; day: string
  distance?: number | null; duration: number; moving?: number | null
  avgSpeed?: number | null; maxSpeed?: number | null
  avgHr?: number | null; maxHr?: number | null; hrZones?: number[] | null
  elevation?: number | null; watts?: number | null; maxWatts?: number | null; cadence?: number | null; kcal?: number | null
  laps?: { distance: number; duration: number; avgHr?: number | null }[]
  splits?: { distance: number; duration: number }[]
  /** Beste Zeiten über Standarddistanzen (Meter → Sekunden), aus der GPS-Spur */
  best?: Record<string, number>
  source: 'manual' | 'live' | 'file' | 'strava' | 'garmin'
  externalId?: string | null
  planId?: string | null; templateId?: string | null
  notes?: string; rating?: number | null; hasTrack?: boolean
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
}
export interface Recurring extends Row {
  weekday: number; templateId?: string | null; name: string; color: string; sport: Sport; rest?: boolean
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
export interface BodyEntry extends Row { key: string; date: string; value: number }

export interface Location extends Row {
  name: string; equipment: string[]
  bar: number; plates: { kg: number; n: number }[]
  steps: { barbell: number; dumbbell: number; machine: number }
  setup: Record<string, string>
}
export interface Media { id: string; blob: Blob; at: number }

export interface ScanSet { type: SetType; weight: number | null; reps: number | null; pct: number | null; rest: number | null; unsure: string[]; raw?: string }
export interface ScanExercise { name: string; exerciseId: string | null; sets: ScanSet[]; note: string; unsure: string[] }
export interface ScanTraining { date: string | null; name: string; exercises: ScanExercise[]; notes: string; unsure: string[]; imported?: boolean }
export interface Scan extends Row { createdAt: number; pages: string[]; engine: 'manual' | 'tesseract' | 'trocr' | 'vision'; trainings: ScanTraining[]; text?: string }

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
  visionConsent: boolean; ocrEngine: 'tesseract' | 'trocr' | 'vision'
}
