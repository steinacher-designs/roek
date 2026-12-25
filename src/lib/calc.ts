import type { Progression, Rounding, Session, SessionExercise, SetType, WarmupConfig, WSet, RefSource, Exercise } from './types'
import { uid } from './format'

const EPS = 1e-9
export const r2 = (v: number) => Math.round(v * 100) / 100
/** Für gespeicherte Gewichte: fein genug, dass Pfundwerte exakt zurückkommen */
export const r5 = (v: number) => Math.round(v * 1e5) / 1e5

export function roundTo(v: number, step: number, mode: Rounding = 'nearest'): number {
  if (!(step > 0)) return r5(v)
  const q = v / step
  const n = mode === 'up' ? Math.ceil(q - EPS) : mode === 'down' ? Math.floor(q + EPS) : Math.floor(q + 0.5 + EPS)
  return r5(n * step)
}

/* ---------- 1RM ---------- */
/** Epley. Eine tatsächlich ausgeführte Einzelwiederholung gilt als realer Wert. */
export const epley = (weight: number, reps: number) => (reps <= 0 ? 0 : reps === 1 ? weight : weight * (1 + reps / 30))
export const pctOf = (ref: number, pct: number) => r5((ref * pct) / 100)
export const pctFrom = (ref: number, weight: number) => (ref > 0 ? (weight / ref) * 100 : 0)

/* ---------- Satztypen ---------- */
export const SET_TYPES: { id: SetType; label: string; short: string }[] = [
  { id: 'W', label: 'Aufwärmsatz', short: 'Aufwärmen' },
  { id: 'A', label: 'Arbeitssatz', short: 'Arbeit' },
  { id: 'D', label: 'Dropsatz', short: 'Drop' },
  { id: 'F', label: 'Satz bis Muskelversagen', short: 'Versagen' },
  { id: 'B', label: 'Back-off-Satz', short: 'Back-off' },
]
export const typeLabel = (t: SetType) => SET_TYPES.find(x => x.id === t)!.label
/** Jeder Satztyp wird für sich nummeriert: W1, W2, 01, 02, D1 … */
export function setLabels(sets: { type: SetType }[]): string[] {
  const n: Record<string, number> = {}
  return sets.map(s => { n[s.type] = (n[s.type] ?? 0) + 1; return s.type === 'A' ? String(n.A).padStart(2, '0') : `${s.type}${n[s.type]}` })
}
/** Position eines Satzes innerhalb seines Typs, für den Vergleich mit dem letzten Training */
export const typeIndex = (sets: { type: SetType }[], i: number) => sets.slice(0, i).filter(s => s.type === sets[i].type).length
export const isWork = (s: { type: SetType }) => s.type !== 'W'

/* ---------- Aufwärmen ---------- */
export const warmupWeight = (ref: number, pct: number, step: number, mode: Rounding, round = true) => {
  const exact = pctOf(ref, pct)
  return { exact, weight: round ? roundTo(exact, step, mode) : exact }
}
export function buildWarmup(cfg: WarmupConfig, ref: number | null, step: number, mode: Rounding): WSet[] {
  if (!cfg.enabled) return []
  return cfg.steps.map(s => ({
    id: uid(), type: 'W', done: false, reps: s.reps, rest: s.rest, pct: s.pct, ref, auto: true, suggested: true,
    weight: ref ? warmupWeight(ref, s.pct, step, mode, cfg.round).weight : null,
  }))
}
/** Offene, nicht von Hand geänderte Aufwärmsätze an ein neues Bezugsgewicht anpassen */
export function recalcWarmup(sets: WSet[], cfg: WarmupConfig | undefined, ref: number, step: number, mode: Rounding): WSet[] {
  if (cfg && !cfg.auto) return sets
  return sets.map(s => (s.type === 'W' && !s.done && s.auto && s.pct != null ? { ...s, ref, weight: warmupWeight(ref, s.pct, step, mode, cfg?.round ?? true).weight } : s))
}

/* ---------- Scheibenrechner ---------- */
export interface PlateResult { underBar: boolean; exact: boolean; total: number; perSide: { kg: number; n: number }[]; below: number | null; above: number | null }
/** Bei gleicher Scheibenzahl zuerst die in jedem Studio üblichen 20er, 10er und 5er, dann die schwersten Scheiben */
const heavier = (a: number[], b: number[], ps: { kg: number }[]) => {
  const odd = (c: number[]) => c.reduce((n, x, i) => n + (ps[i].kg === 25 || ps[i].kg === 15 ? x || 0 : 0), 0)
  if (odd(a) !== odd(b)) return odd(a) < odd(b)
  for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = (a[i] || 0) - (b[i] || 0); if (d) return d > 0 }
  return false
}
function reachable(plates: { kg: number; n: number }[]) {
  // Summe pro Seite → Anzahl je Scheibe, bei Gleichstand gewinnt die Kombination mit weniger Scheiben
  const ps = plates.filter(p => p.kg > 0 && p.n >= 2).sort((a, b) => b.kg - a.kg)
  let map = new Map<number, number[]>([[0, []]])
  ps.forEach((p, i) => {
    const next = new Map(map)
    for (const [sum, c] of map) for (let k = 1; k <= Math.floor(p.n / 2); k++) {
      const s = r5(sum + p.kg * k)
      const cand = [...c]; while (cand.length < i) cand.push(0); cand[i] = k
      const old = next.get(s)
      const cnt = (a: number[]) => a.reduce((x, y) => x + (y || 0), 0)
      if (!old || cnt(cand) < cnt(old) || (cnt(cand) === cnt(old) && heavier(cand, old, ps))) next.set(s, cand)
    }
    map = next
  })
  return { ps, map }
}
export function platesFor(target: number, bar: number, plates: { kg: number; n: number }[]): PlateResult {
  const { ps, map } = reachable(plates)
  const totals = [...map.keys()].map(s => r5(bar + 2 * s)).sort((a, b) => a - b)
  const below = totals.filter(t => t < target - 0.001).pop() ?? null
  const above = totals.find(t => t > target + 0.001) ?? null
  const side = r5((target - bar) / 2)
  const hit = map.get(side)
  const list = (c: number[]) => c.map((n, i) => ({ kg: ps[i].kg, n: n || 0 })).filter(x => x.n > 0)
  if (target < bar - 0.001) return { underBar: true, exact: false, total: bar, perSide: [], below: null, above: bar }
  if (hit) return { underBar: false, exact: true, total: target, perSide: list(hit), below, above }
  const near = below == null ? above! : above == null ? below : target - below <= above - target ? below : above
  return { underBar: false, exact: false, total: near, perSide: list(map.get(r5((near - bar) / 2)) ?? []), below, above }
}

/* ---------- Volumen ---------- */
type ExLike = Pick<SessionExercise, 'kind' | 'unilateral'>
export function setVolume(s: WSet, ex: ExLike, bodyWeight?: number | null): number {
  if (!s.done || !s.reps) return 0
  const f = ex.unilateral ? 2 : 1
  const bw = bodyWeight ?? 0
  switch (ex.kind) {
    case 'weight': return (s.weight ?? 0) * s.reps * f
    case 'bw': return bw * s.reps * f
    case 'bwplus': return (bw + (s.weight ?? 0)) * s.reps * f
    case 'assist': return Math.max(0, bw - (s.weight ?? 0)) * s.reps * f
    default: return 0
  }
}
export interface SessionStats { exercises: number; work: number; warm: number; reps: number; workVolume: number; totalVolume: number; avgRest: number | null }
export function sessionStats(s: Pick<Session, 'exercises' | 'bodyWeight'>, bwVolume = false): SessionStats {
  const bw = bwVolume ? s.bodyWeight : 0
  const o: SessionStats = { exercises: 0, work: 0, warm: 0, reps: 0, workVolume: 0, totalVolume: 0, avgRest: null }
  const rests: number[] = []
  for (const ex of s.exercises) {
    const done = ex.sets.filter(x => x.done)
    if (done.length) o.exercises++
    for (const x of done) {
      const v = setVolume(x, ex, bw)
      o.totalVolume += v
      if (isWork(x)) { o.work++; o.workVolume += v } else o.warm++
      o.reps += x.reps ?? 0
      if (x.restActual) rests.push(x.restActual)
    }
  }
  o.workVolume = r2(o.workVolume); o.totalVolume = r2(o.totalVolume)
  if (rests.length) o.avgRest = rests.reduce((a, b) => a + b, 0) / rests.length
  return o
}

/* ---------- Progression ---------- */
export function suggestProgression(lastSets: WSet[], p: Progression | undefined): number | null {
  if (!p?.enabled) return null
  const work = lastSets.filter(s => s.type === 'A' && s.done && s.weight != null && s.reps != null)
  if (work.length < p.sets) return null
  if (!work.every(s => s.reps! >= p.repMax)) return null
  return r5(Math.min(...work.map(s => s.weight!)) + p.step)
}

/* ---------- Maximalwerte ---------- */
export interface Maxes { rm1: number | null; e1rm: number | null; e1rmFrom?: string; max: number | null }
export function resolveRef(ex: Pick<Exercise, 'refManual' | 'refSource' | 'planned'>, m: Maxes): { value: number | null; source: RefSource } {
  const src = ex.refSource ?? 'manual'
  const v = src === 'manual' ? ex.refManual : src === 'planned' ? ex.planned : src === 'rm1' ? m.rm1 : src === 'e1rm' ? m.e1rm : m.max
  return { value: v ?? null, source: src }
}
export const REF_LABEL: Record<RefSource, string> = {
  manual: 'Eigenes Referenzgewicht', rm1: 'Tatsächliches 1RM', e1rm: 'Geschätztes 1RM', max: 'Höchstes verwendetes Gewicht', planned: 'Geplantes Arbeitsgewicht',
}

/* ---------- Zeit ---------- */
type Clocked = Pick<Session, 'startedAt' | 'pausedAt' | 'pausedMs' | 'endedAt'>
/** Vergangene Sekunden aus Zeitstempeln, unabhängig von laufenden Intervallen */
export const elapsed = (s: Clocked, now = Date.now()) => Math.max(0, ((s.pausedAt ?? s.endedAt ?? now) - s.startedAt - s.pausedMs) / 1000)
export const restLeft = (r: { endsAt: number; pausedLeft?: number | null }, now = Date.now()) => (r.pausedLeft != null ? r.pausedLeft : Math.max(0, (r.endsAt - now) / 1000))
