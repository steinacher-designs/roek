import type { Activity, BodyEntry, Session, Settings } from './types'
import { addDays, dayKey, diffDays } from './format'
import { elapsed } from './calc'

/* Kalorienverbrauch. Schätzung aus festen, veröffentlichten Formeln, alles auf dem Gerät.
   Grundumsatz: Mifflin-St Jeor 1990. Krafttraining: Compendium of Physical Activities 2024, 3,5 bis 6 MET.
   Laufen und Gehen: ACSM. Puls bei Ausdauer: Keytel 2005. Alltag: PAL-Werte der DGE oder gemessene Schritte.
   Aktive Kalorien zählen immer nur, was über den Ruheverbrauch hinausgeht. */
export interface EnergyCfg { on: boolean; live: boolean; born: number | null; sex: 'f' | 'm' | null; pal: number }
export const DEFAULT_ENERGY: EnergyCfg = { on: false, live: true, born: null, sex: null, pal: 1.4 }
export const energyCfg = (s: Pick<Settings, 'energy'>): EnergyCfg => ({ ...DEFAULT_ENERGY, ...s.energy })
export interface Person { kg: number | null; cm: number | null; age: number | null; sex: 'f' | 'm' | null; pal: number; maxHr: number | null; rhr: number | null }
export type Src = 'est' | 'hr' | 'watch' | 'own'
export interface Burn { kcal: number; src: Src }
export const SRC: Record<Src, string> = { est: 'Geschätzt aus Dauer, Sätzen und Gewicht', hr: 'Geschätzt mit Puls', watch: 'Von der Uhr', own: 'Von dir eingetragen' }
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
export const ageOf = (born: number | null | undefined, year = new Date().getFullYear()) => (born && year - born >= 14 && year - born <= 100 ? year - born : null)
/** Eingetragener Maximalpuls, sonst 208 minus 0,7 mal Alter (Tanaka 2001) */
export const maxHrOf = (s: Pick<Settings, 'maxHr' | 'energy'>) => { const a = ageOf(s.energy?.born); return s.maxHr ?? (a ? Math.round(208 - 0.7 * a) : null) }
export function personOf(s: Settings, body: BodyEntry[], kg: number | null | undefined): Person { const c = energyCfg(s); const r = body.filter(b => b.key === 'rhr').sort((a, b) => b.date.localeCompare(a.date))[0]; return { kg: kg ?? null, cm: s.height, age: ageOf(c.born), sex: c.sex, pal: c.pal, maxHr: maxHrOf(s), rhr: r?.value ?? null } }

/** Grundumsatz je Tag. Ohne Angabe zum Geschlecht der Mittelwert beider Formeln. */
export function basal(p: Person): number | null { if (!p.kg || !p.cm || !p.age) return null; return Math.round(10 * p.kg + 6.25 * p.cm - 5 * p.age + (p.sex === 'm' ? 5 : p.sex === 'f' ? -161 : -78)) }
export const lacks = (p: Person) => [!p.kg && 'Körpergewicht', !p.cm && 'Körpergröße', !p.age && 'Geburtsjahr'].filter((x): x is string => !!x)

/* ---------- Krafttraining ---------- */
const LONG = 6 * 60
/** Zeit unter Belastung, Trainingszeit ohne lange Unterbrechungen und daraus die Intensität */
export function effort(s: Session, now = Date.now()): { work: number; time: number; met: number } {
  const done = s.exercises.flatMap(e => e.sets.filter(x => x.done)); const work = done.reduce((n, x) => n + (x.time ? Math.min(x.time, 600) : x.reps ? x.reps * 4 : 35), 0)
  const all = s.status === 'active' ? elapsed(s, now) : s.duration; const at = done.map(x => x.doneAt).filter((x): x is number => !!x && x >= s.startedAt).sort((a, b) => a - b)
  // Vergessene Uhren und lange Unterbrechungen: Mehr als sechs Minuten zwischen zwei Sätzen zählen nicht als Training
  let idle = 0; if (at.length >= 2) { for (let i = 1; i < at.length; i++) idle += Math.max(0, (at[i] - at[i - 1]) / 1000 - LONG); if (s.status !== 'active') { const end = s.startedAt + s.pausedMs + all * 1000; idle += Math.max(0, (end - at[at.length - 1]) / 1000 - 15 * 60) } }
  idle = Math.max(0, idle - s.pausedMs / 1000); const time = Math.max(Math.min(all, work), all - idle)
  const share = time ? work / time : 0; return { work, time, met: 3.5 + 2.5 * clamp((share - 0.12) / 0.23, 0, 1) }
}
export function strengthBurn(s: Session, p: Person, now = Date.now()): Burn | null {
  const own = s.energy?.src === 'own' ? s.energy : null; if (own) return own; if (s.watch?.kcal && s.watch.source !== 'band') return { kcal: Math.round(s.watch.kcal), src: 'watch' }
  const kg = s.bodyWeight ?? p.kg; if (!kg) return null; const e = effort(s, now); if (e.time < 60) return null; let met = e.met; let src: Src = 'est'; const hr = s.watch?.avgHr
  // Bei Krafttraining steigt der Puls stärker als der Verbrauch. Er verschiebt die Schätzung deshalb nur innerhalb der belegten Spanne.
  if (hr && p.maxHr && p.maxHr > hr) { const r = p.rhr && p.rhr < 90 ? p.rhr : 65; met = (met + 3.5 + 2.5 * clamp(((hr - r) / (p.maxHr - r) - 0.35) / 0.3, 0, 1)) / 2; src = 'hr' }
  return { kcal: Math.round(((met - 1) * kg * e.time) / 3600), src }
}

/* ---------- Ausdauer ---------- */
const KIND: [RegExp, number][] = [[/yoga|stretch|mobil|dehn/i, 2.5], [/swim|schwimm/i, 6], [/row|ruder/i, 7], [/box|combat|kampf|judo|bjj|ringen|martial/i, 7], [/hiit|circuit|zirkel/i, 7], [/ski|snow/i, 6.5], [/tennis|soccer|fu(ß|ss)ball|basketball|squash/i, 7], [/climb|kletter/i, 6]]
const RIDE: [number, number][] = [[16, 4], [19, 6.8], [22.5, 8], [25.7, 10], [999, 12]]
const walks = (a: Activity) => /walk|hik|wander|spazier|geh/i.test(`${a.kind ?? ''} ${a.name}`) || (a.sport === 'run' && !!a.distance && a.distance / (a.moving ?? a.duration) < 1.95)
export function activityBurn(a: Activity, p: Person): Burn | null {
  const t = a.moving ?? a.duration; const rest = p.kg ? (p.kg * t) / 3600 : 0
  // Garmin und Strava rechnen den Ruheverbrauch mit, Apple nicht
  if (a.kcal) return a.source === 'manual' ? { kcal: Math.round(a.kcal), src: 'own' } : { kcal: Math.max(0, Math.round(a.kcal - (a.source === 'apple' ? 0 : rest))), src: 'watch' }
  if (!p.kg || t < 60) return null; const km = (a.distance ?? 0) / 1000; const up = (a.elevation ?? 0) / 1000
  if (walks(a) && km) return { kcal: Math.round(p.kg * (0.5 * km + 9 * up)), src: 'est' }
  if (a.sport === 'run' && km) return { kcal: Math.round(p.kg * (km + 4.5 * up)), src: 'est' }
  if (a.sport === 'ride' && a.watts) return { kcal: Math.round((a.watts * t) / 1004), src: 'est' }
  if (a.avgHr && a.avgHr >= 90 && p.age && p.sex) { const k = p.sex === 'm' ? -55.0969 + 0.6309 * a.avgHr + 0.1988 * p.kg + 0.2017 * p.age : -20.4022 + 0.4472 * a.avgHr - 0.1263 * p.kg + 0.074 * p.age; return { kcal: Math.max(0, Math.round((k / 4.184) * (t / 60) - rest)), src: 'hr' } }
  const v = km / (t / 3600); const met = a.sport === 'ride' ? (km ? RIDE.find(x => v < x[0])![1] : 6) : a.sport === 'run' ? 8 : KIND.find(x => x[0].test(`${a.kind ?? ''} ${a.name}`))?.[1] ?? 4.5
  return { kcal: Math.round((met - 1) * rest), src: 'est' }
}

/* ---------- Tag ---------- */
export interface DayBurn { day: string; strength: number; endurance: number; /** Bewegung im Alltag. null: weder gemessen noch berechenbar */ daily: number | null; dailySrc: 'steps' | 'device' | 'pal' | null; steps: number | null; rest: number | null; /** Aktiv gesamt */ active: number; total: number | null; unknown: number; /** Anteil des laufenden Tages */ part: number }
export interface BurnData { sessions: Session[]; activities: Activity[]; body: BodyEntry[] }
export interface BurnIndex { s: Map<string, Session[]>; a: Map<string, Activity[]>; b: Map<string, BodyEntry> }
export function burnIndex(d: BurnData): BurnIndex { const s: BurnIndex['s'] = new Map(); const a: BurnIndex['a'] = new Map(); const b: BurnIndex['b'] = new Map(); for (const x of d.sessions) if (x.status === 'done') { const k = dayKey(x.startedAt); s.set(k, [...(s.get(k) ?? []), x]) } for (const x of d.activities) a.set(x.day, [...(a.get(x.day) ?? []), x]); for (const x of d.body) if (x.key === 'steps' || x.key === 'kcal') b.set(x.id, x); return { s, a, b } }
const RANK: Record<string, number> = { garmin: 0, apple: 1, file: 2, live: 3, manual: 4, strava: 5 }
/** Einheiten, die sich mehr als zur Hälfte überschneiden, sind dieselbe und zählen einmal */
export function unique(s: Session[], a: Activity[]): Activity[] { const seen = s.map(x => [x.startedAt, x.startedAt + x.pausedMs + x.duration * 1000]); return [...a].sort((x, y) => (RANK[x.source] ?? 9) - (RANK[y.source] ?? 9)).filter(x => { const e = x.startedAt + x.duration * 1000; if (seen.some(q => Math.min(q[1], e) - Math.max(q[0], x.startedAt) > 0.5 * Math.min(q[1] - q[0], e - x.startedAt))) return false; seen.push([x.startedAt, e]); return true }) }
export function dayBurn(day: string, ix: BurnIndex, p: Person, now = Date.now()): DayBurn {
  const today = dayKey(now); const mid = new Date(now); const part = day < today ? 1 : day > today ? 0 : clamp((mid.getHours() * 60 + mid.getMinutes()) / 1440, 0, 1)
  const S = ix.s.get(day) ?? []; const A = unique(S, ix.a.get(day) ?? []); let unknown = 0; const sum = (l: (Burn | null)[]) => l.reduce((n, x) => { if (!x) unknown++; return n + (x?.kcal ?? 0) }, 0)
  const strength = sum(S.map(s => s.energy ?? strengthBurn(s, p, now))); const endurance = sum(A.map(a => activityBurn(a, p))); const rest = basal(p); const steps = ix.b.get(`steps:${day}`)?.value ?? null; const dev = ix.b.get(`kcal:${day}`)?.value
  let daily: number | null = null; let dailySrc: DayBurn['dailySrc'] = null
  if (dev != null) { daily = Math.max(0, Math.round(dev - strength - endurance)); dailySrc = 'device' }
  else if (steps != null && p.kg) {
    // Schritte aus Läufen und Wanderungen stecken schon in der Einheit
    const stride = 0.00414 * (p.cm ?? 170); const inside = A.reduce((n, a) => n + (a.distance && a.sport !== 'ride' ? a.distance / (walks(a) ? stride : 1.05) : 0), 0); daily = Math.round((Math.max(0, steps - inside) * stride * 0.5 * p.kg) / 1000); dailySrc = 'steps'
  } else if (rest) { daily = Math.round(rest * (p.pal - 1.2) * part); dailySrc = 'pal' }
  const active = strength + endurance + (daily ?? 0); const base = rest == null ? null : Math.round(rest * part); return { day, strength, endurance, daily, dailySrc, steps, rest: base, active, total: rest == null ? null : Math.round(rest * 1.2 * part) + active, unknown, part }
}
export const DAILY: Record<'steps' | 'device' | 'pal', string> = { steps: 'Aus gemessenen Schritten', device: 'Von Uhr oder Handy gemessen', pal: 'Aus deiner Angabe zum Alltag' }
export interface Bucket { from: string; to: string; k: string; label: string }
/** Mittel je Tag für jeden Abschnitt. Tage in der Zukunft und der laufende Tag bleiben außen vor. */
export function burnSeries(b: Bucket[], ix: BurnIndex, p: Person, today = dayKey()) { return b.map(x => { const n = Math.max(0, diffDays(x.to < today ? x.to : addDays(today, -1), x.from) + 1); const l = Array.from({ length: n }, (_, i) => dayBurn(addDays(x.from, i), ix, p)); const avg = (f: (d: DayBurn) => number | null) => { const v = l.map(f).filter((y): y is number => y != null); return v.length ? Math.round(v.reduce((a, c) => a + c, 0) / v.length) : undefined }; return { ...x, strength: avg(d => d.strength), endurance: avg(d => d.endurance), daily: avg(d => d.daily), total: avg(d => d.total), days: n } }) }
/** Gerundet, weil eine Schätzung keine Einerstellen kennt */
export const round = (v: number) => (v < 50 ? Math.round(v / 5) * 5 : Math.round(v / 10) * 10)
