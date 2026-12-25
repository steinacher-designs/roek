import type { Template, TemplateItem, TemplateSet, EnduranceTarget, WarmupTemplate, Settings, Location } from '../lib/types'

export const COLORS = ['#828B68', '#657E89', '#925E59', '#B47753', '#C0AB83', '#82988B', '#7C7466', '#6E7F9A', '#9A7F6B', '#8E8A5E', '#5F7A72', '#7F6A78', '#AAA99E', '#484B47']
const work = (id: string, n: number, repMin: number, repMax: number): TemplateSet[] => Array.from({ length: n }, (_, i) => ({ id: `${id}-${i}`, type: 'A', repMin, repMax }))
const item = (t: string, e: string, n: number, a: number, b: number, rest?: number): TemplateItem => ({ id: `${t}-${e}`, exerciseId: e, sets: work(`${t}-${e}`, n, a, b), rest: rest ?? null })
const S = (id: string, name: string, color: string, desc: string, muscles: string[], ex: [string, number, number, number, number?][], order: number): Template =>
  ({ id: `tpl-${id}`, name, color, sport: 'strength', desc, muscles, order, items: ex.map(e => item(id, ...e)) })
const E = (id: string, name: string, color: string, sport: 'run' | 'ride', desc: string, endurance: EnduranceTarget, order: number): Template =>
  ({ id: `tpl-${id}`, name, color, sport, desc, muscles: [], items: [], endurance, order })

export const TEMPLATES: Template[] = [
  S('push', 'Push', '#828B68', 'Brust, Schulter & Trizeps', ['Brust', 'Schultern', 'Trizeps'], [['bankdruecken', 3, 6, 8, 180], ['kh-schraegbank', 3, 8, 10], ['schulterdruecken-kh', 3, 8, 10], ['kabel-cross', 3, 10, 15, 90], ['seitheben', 3, 12, 15, 75], ['trizeps-seil', 3, 10, 12, 75], ['trizeps-ueberkopf-kabel', 3, 10, 12, 75]], 0),
  S('pull', 'Pull', '#657E89', 'Rücken & Bizeps', ['Latissimus', 'Oberer Rücken', 'Bizeps'], [['klimmzuege', 3, 6, 10, 150], ['rudern-lh', 3, 6, 8, 150], ['latzug-eng', 3, 8, 12], ['rudern-kabel', 3, 10, 12], ['face-pulls', 3, 12, 15, 75], ['bizeps-sz', 3, 8, 12, 75], ['bizeps-hammer', 3, 10, 12, 75]], 1),
  S('legs', 'Legs', '#925E59', 'Beine & Gesäß', ['Quadrizeps', 'Beinbeuger', 'Gesäß', 'Waden'], [['kniebeugen', 3, 6, 8, 180], ['rdl', 3, 8, 10, 150], ['beinpresse', 3, 10, 12], ['beinbeuger', 3, 10, 12, 90], ['beinstrecker', 3, 12, 15, 90], ['waden-stehend', 4, 10, 15, 60]], 2),
  S('upper', 'Upper Body', '#7C7466', 'Gesamter Oberkörper', ['Brust', 'Oberer Rücken', 'Schultern'], [['bankdruecken', 3, 6, 8, 180], ['rudern-lh', 3, 6, 8, 150], ['schulterdruecken-kh', 3, 8, 10], ['latzug', 3, 8, 12], ['bizeps-kh', 3, 10, 12, 75], ['trizeps-kabel', 3, 10, 12, 75]], 6),
  S('lower', 'Lower Body', '#9A7F6B', 'Beine & unterer Rücken', ['Quadrizeps', 'Beinbeuger', 'Gesäß'], [['kniebeugen', 3, 6, 8, 180], ['kreuzheben', 3, 4, 6, 180], ['bulgarian', 3, 8, 10], ['beinbeuger-sitzend', 3, 10, 12, 90], ['waden-sitzend', 4, 12, 15, 60]], 7),
  S('full', 'Full Body', '#8E8A5E', 'Ganzkörper', ['Quadrizeps', 'Brust', 'Oberer Rücken'], [['kniebeugen', 3, 6, 8, 180], ['bankdruecken', 3, 6, 8, 180], ['rudern-lh', 3, 8, 10, 150], ['schulterdruecken-kh', 3, 8, 10], ['rdl', 3, 8, 10, 150], ['plank', 3, 0, 0, 60]], 8),
  S('brust-ruecken', 'Brust und Rücken', '#5F7A72', 'Druck und Zug im Wechsel', ['Brust', 'Latissimus', 'Oberer Rücken'], [['bankdruecken', 3, 6, 8, 180], ['klimmzuege', 3, 6, 10, 150], ['kh-schraegbank', 3, 8, 10], ['rudern-kabel', 3, 8, 12], ['kabel-cross', 3, 12, 15, 90], ['ueberzug-kabel', 3, 12, 15, 90]], 9),
  S('schultern-arme', 'Schultern und Arme', '#7F6A78', 'Schultern, Bizeps & Trizeps', ['Schultern', 'Bizeps', 'Trizeps'], [['schulterdruecken', 3, 6, 8, 150], ['seitheben', 4, 12, 15, 75], ['reverse-butterfly', 3, 12, 15, 75], ['bizeps-sz', 3, 8, 12, 75], ['trizeps-french', 3, 8, 12, 75], ['bizeps-hammer', 3, 10, 12, 75], ['trizeps-seil', 3, 10, 12, 75]], 10),
  E('run', 'Run', '#C0AB83', 'run', 'Lockerer Dauerlauf', { km: 8, min: 45 }, 3),
  E('intervall', 'Intervalle', '#B47753', 'run', 'Schnelle Abschnitte mit Trabpausen', { min: 50, intervals: { warm: 900, reps: 6, work: 180, rest: 120, cool: 600 } }, 11),
  E('longrun', 'Long Run', '#82988B', 'run', 'Langer, ruhiger Lauf', { km: 16, min: 95 }, 5),
  E('cycle', 'Cycle', '#6E7F9A', 'ride', 'Grundlagenfahrt', { km: 40, min: 90 }, 4),
]

export const WARMUPS: WarmupTemplate[] = [
  { id: 'wu-standard', name: 'Standard Warm-up', builtin: true, steps: [{ pct: 30, reps: 12, rest: 60 }, { pct: 60, reps: 8, rest: 60 }] },
  { id: 'wu-heavy', name: 'Heavy Compound', builtin: true, steps: [{ pct: 20, reps: 12, rest: 45 }, { pct: 40, reps: 8, rest: 60 }, { pct: 55, reps: 5, rest: 75 }, { pct: 70, reps: 3, rest: 90 }, { pct: 80, reps: 1, rest: 120 }] },
  { id: 'wu-personal', name: 'Persönliches Warm-up', builtin: true, steps: [{ pct: 40, reps: 10, rest: 60 }, { pct: 60, reps: 6, rest: 60 }, { pct: 75, reps: 3, rest: 90 }] },
  { id: 'wu-none', name: 'Nur Arbeitssätze', builtin: true, steps: [] },
]

const ALL_PLATES = [25, 20, 15, 10, 5, 2.5, 1.25, 0.5]
export const LOCATIONS: Location[] = [
  { id: 'loc-gym', name: 'Fitnessstudio', equipment: ['Langhantel', 'Kurzhantel', 'Maschine', 'Kabelzug', 'Körpergewicht', 'Kettlebell', 'SZ-Stange', 'Multipresse', 'Trap-Bar', 'Band', 'Sonstiges'], bar: 20, plates: ALL_PLATES.map(kg => ({ kg, n: kg === 0.5 ? 2 : kg === 25 ? 8 : kg === 20 ? 8 : 6 })), steps: { barbell: 2.5, dumbbell: 2, machine: 5 }, setup: {} },
  { id: 'loc-home', name: 'Home Gym', equipment: ['Langhantel', 'Kurzhantel', 'Körpergewicht', 'Band'], bar: 20, plates: [{ kg: 20, n: 2 }, { kg: 15, n: 2 }, { kg: 10, n: 4 }, { kg: 5, n: 4 }, { kg: 2.5, n: 2 }, { kg: 1.25, n: 2 }], steps: { barbell: 2.5, dumbbell: 2.5, machine: 5 }, setup: {} },
  { id: 'loc-out', name: 'Outdoor', equipment: ['Körpergewicht', 'Band'], bar: 20, plates: [], steps: { barbell: 2.5, dumbbell: 2, machine: 5 }, setup: {} },
]

export const DEFAULT_SETTINGS: Settings = {
  id: 'main', onboarded: false, name: '', height: null, goal: '', experience: '',
  daysPerWeek: 3, prefDays: [], sports: { strength: true, run: true, ride: true },
  equipment: ['Langhantel', 'Kurzhantel', 'Maschine', 'Kabelzug', 'Körpergewicht', 'Kettlebell', 'SZ-Stange', 'Multipresse', 'Trap-Bar', 'Band', 'Sonstiges'],
  unit: 'kg', defaultSets: 3, rest: { W: 60, A: 120, H: 180, D: 0, F: 180, B: 120 }, heavyPct: 85, autoRest: true,
  rounding: 'nearest', steps: { barbell: 2.5, dumbbell: 2, machine: 5 },
  showPct: false, overload: true, bwVolume: false, haptics: true, sound: false, notify: false, wakeLock: true,
  reminders: { on: false, time: '17:00' }, locationId: 'loc-gym', maxHr: null, targetWeight: null,
  measures: ['Oberarm', 'Brust', 'Bauch', 'Oberschenkel'],
  dashboard: ['sessions', 'time', 'km', 'last', 'goal', 'record'],
  appearance: { bg: 'forest', brightness: 38, blur: 4, glass: 55, accent: '#98A18A', sat: 95 },
  rir: false, bigNumbers: false, recapSeen: {}, recapSound: true, shareHide: [], shareFields: ['duration', 'sets', 'volume', 'records'], stravaSend: false, trackEndurance: false, flowAuto: true, flowSound: true, moves: [],
  supabaseUrl: '', supabaseKey: '', ocrEngine: 'tesseract', avatarHome: true, intro: true, ext: { duo: false, battle: false, foryou: false, photos: false },
}
