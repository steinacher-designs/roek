import type { FoodLog, FuelCfg, FuelGoal, FuelMeal, FuelPrefs, Nut, PlanEntry, Session, Activity } from '../lib/types'
import { dayKey, num } from '../lib/format'

export const KEYS = ['kcal', 'p', 'c', 'f', 'fib', 'sug', 'sat', 'salt'] as const
export type NKey = (typeof KEYS)[number]
export const LABEL: Record<NKey, string> = { kcal: 'Energie', p: 'Protein', c: 'Kohlenhydrate', f: 'Fett', fib: 'Ballaststoffe', sug: 'Zucker', sat: 'Gesättigte Fettsäuren', salt: 'Salz' }
export const NONE: Nut = { kcal: null, p: null, c: null, f: null, fib: null, sug: null, sat: null, salt: null }
/** Werte aus einer Tabellenzeile: kcal, Protein, Kohlenhydrate, Fett, Ballaststoffe, Zucker, gesättigt, Salz */
export const nutOf = (a: (number | null)[]): Nut => Object.fromEntries(KEYS.map((k, i) => [k, a[i] ?? null])) as unknown as Nut
export const scale = (n: Nut, k: number): Nut => Object.fromEntries(KEYS.map(x => [x, n[x] == null ? null : n[x]! * k])) as unknown as Nut

/** Summe mit Merkliste, welche Angaben irgendwo fehlen. Fehlendes zählt nicht als Null. */
export interface Sum { n: Nut; missing: Set<NKey>; count: number }
export function sum(l: Nut[]): Sum {
  const n = { ...NONE }; const missing = new Set<NKey>()
  for (const x of l) for (const k of KEYS) if (x[k] == null) missing.add(k); else n[k] = (n[k] ?? 0) + x[k]!
  return { n, missing, count: l.length }
}
/** Nährwerte eines Eintrags für seine Menge */
export const total = (e: Pick<FoodLog, 'kind' | 'b' | 'bg' | 'g' | 'amount'>): Nut => (e.kind === 'free' ? NONE : e.kind === 'quick' || !e.bg || e.g == null ? scale(e.b, e.amount || 1) : scale(e.b, e.g / e.bg))
/** Gramm aus Menge und Einheit. Unbekannte Einheiten liefern null statt einer geratenen Zahl. */
export function grams(amount: number, unit: string, units: { name: string; g: number }[] = []): number | null {
  if (unit === 'g' || unit === 'ml') return amount
  const u = units.find(x => x.name === unit); return u ? amount * u.g : null
}
export const kcal = (v: number | null | undefined) => (v == null ? '–' : num(Math.round(v), 0))
export const gr = (v: number | null | undefined) => (v == null ? '–' : num(v < 10 ? Math.round(v * 10) / 10 : Math.round(v), 1))
export const fromMacros = (g: Pick<FuelGoal, 'p' | 'c' | 'f'>) => (g.p == null || g.c == null || g.f == null ? null : Math.round(g.p * 4 + g.c * 4 + g.f * 9))
export const kj = (v: number) => Math.round(v * 4.184)

/* ---------- Ziele ---------- */
/** Darunter plant und rechnet RØK nicht. Niedrigere Ziele gehören in ärztliche Begleitung. */
export const FLOOR = 1200
export const NOGOAL: FuelGoal = { kcal: null, p: null, c: null, f: null, fib: null, sug: null, water: null }
export function goalOn(c: FuelCfg, day: string, training: boolean): FuelGoal {
  const l = [...c.goals].sort((a, b) => a.from.localeCompare(b.from)); const g = [...l].reverse().find(x => x.from <= day) ?? l[0]
  return g ? (training || !g.rest ? g.train : g.rest) : NOGOAL
}
export const hasGoal = (g: FuelGoal) => g.kcal != null || g.p != null || g.c != null || g.f != null
/** Trainingstag: etwas geplant, das nicht ausgefallen ist, oder etwas gemacht */
export function trainsOn(day: string, d: { plan: PlanEntry[]; sessions: Session[]; activities: Activity[] }, today = dayKey()): boolean {
  if (d.sessions.some(s => dayKey(s.startedAt) === day) || d.activities.some(a => a.day === day)) return true
  return day >= today && d.plan.some(p => p.date === day && !p.rest && !p.skipped)
}

/* ---------- Voreinstellungen ---------- */
export const MEALS: FuelMeal[] = [
  { id: 'fr', name: 'Frühstück', on: true, time: '07:30', main: true }, { id: 'mi', name: 'Mittagessen', on: true, time: '12:30', main: true }, { id: 'ab', name: 'Abendessen', on: true, time: '18:30', main: true }, { id: 'sn', name: 'Snacks', on: true, time: '15:30', main: false },
  { id: 'pre', name: 'Pre-Workout', on: false, time: '16:00', main: false }, { id: 'post', name: 'Post-Workout', on: false, time: '19:00', main: false },
]
export const PREFS: FuelPrefs = { at: 0, diet: 'all', allergens: [], strict: true, no: [], like: [], cuisines: [], budget: null, maxMin: null, perDay: 4, equip: ['h', 'b', 'm', 'w', 'k'], level: 2, prep: false, persons: 1, variety: 2, dorm: false }
export const DEFAULT_FUEL: FuelCfg = {
  at: 0, parts: { diary: false, recipes: false, plan: false, train: false, shop: false, prep: false, duo: false, after: false }, goals: [], auto: false, show: { fib: false, sug: false, water: false }, glass: 250,
  meals: MEALS, home: 'mid', wrapped: false, insights: false, active: false, prefs: PREFS, fav: [], hide: [], prices: {}, trainAt: '17:00',
}
export const fuelOf = (f?: FuelCfg | null): FuelCfg => (f ? { ...DEFAULT_FUEL, ...f, parts: { ...DEFAULT_FUEL.parts, ...f.parts }, show: { ...DEFAULT_FUEL.show, ...f.show }, prefs: { ...PREFS, ...f.prefs }, meals: f.meals?.length ? f.meals : MEALS } : DEFAULT_FUEL)
/** Welche Mahlzeitart eine eigene Mahlzeit am ehesten ist: F Frühstück, M Mittag, A Abend, S Snack */
export function slotOf(m: FuelMeal): 'F' | 'M' | 'A' | 'S' { if (!m.main) return 'S'; const h = Number(m.time.slice(0, 2)) || 12; return h < 10 ? 'F' : h < 16 ? 'M' : 'A' }
export const mealsOn = (c: FuelCfg) => c.meals.filter(m => m.on)
export const byTime = (l: FuelMeal[]) => [...l].sort((a, b) => a.time.localeCompare(b.time))
/** Mahlzeit zur Uhrzeit, für die schnelle Eingabe */
export function mealNow(c: FuelCfg, at = new Date()): FuelMeal | undefined {
  const t = at.getHours() * 60 + at.getMinutes(); const m = (x: FuelMeal) => Number(x.time.slice(0, 2)) * 60 + Number(x.time.slice(3))
  return [...mealsOn(c)].sort((a, b) => Math.abs(m(a) - t) - Math.abs(m(b) - t))[0]
}

/* ---------- Vollständigkeit ---------- */
/** Ein Tag gilt als vollständig, wenn du ihn abschließt oder jede Hauptmahlzeit einen Eintrag mit bekannter Energie hat. */
export function dayState(c: FuelCfg, log: FoodLog[], mark?: 'done' | 'open' | null): 'none' | 'part' | 'full' {
  const l = log.filter(e => !e.plan && e.kind !== 'free'); if (!l.length) return 'none'; if (mark === 'done') return 'full'; if (mark === 'open') return 'part'
  const main = mealsOn(c).filter(m => m.main); return main.length > 1 && main.every(m => l.some(e => e.meal === m.id && total(e).kcal != null)) && l.every(e => total(e).kcal != null) ? 'full' : 'part'
}
