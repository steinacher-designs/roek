import type { Activity, Break, PlanEntry, Session, SessionExercise, Settings, Template, WeekGoal, WSet } from './types'
import { elapsed, epley, isWork, r2, sessionStats, setVolume, type Maxes } from './calc'
import { addDays, dayKey, unitFor, w as wt, weekStart } from './format'

/** Eigenständige Mobility- und Stretching-Einheiten zählen als Einheit, nicht als Ausdauer */
export const MOBILITY = 'Mobility'
export const doneSessions = (all: Session[]) => all.filter(s => s.status === 'done')

/* ---------- Übungen ---------- */
export interface ExPoint {
  session: Session; ex: SessionExercise; at: number
  max: number | null; e1rm: number | null; rm1: number | null; reps: number; bestReps: number
  workVolume: number; totalVolume: number; sets: number; warmSets: number; warmMax: number | null; avgRest: number | null; best: WSet | null; time: number; dist: number
}
export function exercisePoints(sessions: Session[], exerciseId: string, bwVolume = false): ExPoint[] {
  const out: ExPoint[] = []
  for (const s of sessions) {
    if (s.status !== 'done') continue
    for (const ex of s.exercises) {
      if (ex.exerciseId !== exerciseId) continue
      const done = ex.sets.filter(x => x.done); if (!done.length) continue
      const wk = done.filter(isWork); const wm = done.filter(x => !isWork(x))
      const wt = wk.filter(x => x.weight != null && x.reps)
      const mx = (a: number[]) => (a.length ? Math.max(...a) : null)
      const rests = done.map(x => x.restActual).filter((x): x is number => !!x)
      const best = wt.reduce<WSet | null>((b, x) => (!b || x.weight! > b.weight! || (x.weight === b.weight && x.reps! > b.reps!) ? x : b), null)
      out.push({
        session: s, ex, at: s.startedAt, max: mx(wt.map(x => x.weight!)), e1rm: mx(wt.map(x => r2(epley(x.weight!, x.reps!)))),
        rm1: mx(wt.filter(x => x.reps === 1).map(x => x.weight!)),
        reps: wk.reduce((a, x) => a + (x.reps ?? 0), 0), bestReps: Math.max(0, ...wk.map(x => x.reps ?? 0)),
        workVolume: wk.reduce((a, x) => a + setVolume(x, ex, bwVolume ? s.bodyWeight : 0), 0), totalVolume: done.reduce((a, x) => a + setVolume(x, ex, bwVolume ? s.bodyWeight : 0), 0),
        sets: wk.length, warmSets: wm.length, warmMax: mx(wm.filter(x => x.weight != null).map(x => x.weight!)),
        avgRest: rests.length ? rests.reduce((a, b) => a + b, 0) / rests.length : null, best,
        time: Math.max(0, ...wk.map(x => x.time ?? 0)), dist: Math.max(0, ...wk.map(x => x.dist ?? 0)),
      })
    }
  }
  return out.sort((a, b) => a.at - b.at)
}
export function maxesOf(points: ExPoint[]): Maxes {
  const o: Maxes = { rm1: null, e1rm: null, max: null }
  for (const p of points) {
    if (p.rm1 != null && (o.rm1 == null || p.rm1 > o.rm1)) o.rm1 = p.rm1
    if (p.e1rm != null && (o.e1rm == null || p.e1rm > o.e1rm)) { o.e1rm = p.e1rm; const b = p.ex.sets.filter(x => x.done && isWork(x) && x.weight != null && x.reps).sort((x, y) => epley(y.weight!, y.reps!) - epley(x.weight!, x.reps!))[0]; o.e1rmFrom = b ? `${wt(b.weight, unitFor(p.ex.exerciseId))} × ${b.reps}` : undefined }
    if (p.max != null && (o.max == null || p.max > o.max)) o.max = p.max
  }
  return o
}

/* ---------- Letztes Training (Ghost) ---------- */
export interface Ghost { session: Session; ex: SessionExercise }
export function ghosts(sessions: Session[], exerciseId: string, before = Infinity): Ghost[] {
  return sessions.filter(s => s.status === 'done' && s.startedAt < before)
    .flatMap(s => s.exercises.filter(e => e.exerciseId === exerciseId && e.sets.some(x => x.done)).map(ex => ({ session: s, ex })))
    .sort((a, b) => b.session.startedAt - a.session.startedAt)
}
/** Vergleichssatz desselben Typs: Aufwärmsätze nur mit Aufwärmsätzen, Arbeitssätze nur mit Arbeitssätzen */
export function ghostSet(g: Ghost | undefined, type: WSet['type'], index: number): WSet | undefined {
  return g?.ex.sets.filter(s => s.done && s.type === type)[index]
}

/* ---------- Rekorde ---------- */
export interface PR { exerciseId: string; name: string; value: number; reps: number; prev: number; at: number; sessionId: string; kind: 'weight' | 'reps' }
/** Rekorde werden immer aus der Historie abgeleitet und sind damit nach jeder Bearbeitung korrekt. Der erste Eintrag einer Übung ist Ausgangswert, kein Rekord. */
export function records(sessions: Session[]): PR[] {
  const best = new Map<string, number>(); const out: PR[] = []
  for (const s of doneSessions(sessions).sort((a, b) => a.startedAt - b.startedAt)) for (const ex of s.exercises) {
    const wk = ex.sets.filter(x => x.done && isWork(x) && x.reps)
    if (!wk.length) continue
    const byReps = ex.kind === 'bw' || (ex.kind === 'bwplus' && wk.every(x => !x.weight))
    if (ex.kind === 'time' || ex.kind === 'distance' || ex.kind === 'assist') continue
    const top = wk.reduce((b, x) => (byReps ? (x.reps! > b.reps! ? x : b) : (x.weight ?? 0) > (b.weight ?? 0) ? x : b))
    const v = byReps ? top.reps! : top.weight ?? 0
    const k = `${ex.exerciseId}:${byReps ? 'r' : 'w'}`; const old = best.get(k)
    if (old == null) { best.set(k, v); continue }
    if (v > old + (byReps ? 0 : 0.01)) { best.set(k, v); out.push({ exerciseId: ex.exerciseId, name: ex.name, value: v, reps: top.reps!, prev: old, at: s.startedAt, sessionId: s.id, kind: byReps ? 'reps' : 'weight' }) }
  }
  return out
}

/* ---------- Vergleich und Dauer ---------- */
export function comparable(s: Session, sessions: Session[]): Session | undefined {
  const prev = doneSessions(sessions).filter(x => x.id !== s.id && x.startedAt < s.startedAt).sort((a, b) => b.startedAt - a.startedAt)
  if (s.templateId) { const t = prev.find(x => x.templateId === s.templateId); if (t) return t }
  const ids = new Set(s.exercises.map(e => e.exerciseId))
  return prev.find(x => x.exercises.filter(e => ids.has(e.exerciseId)).length >= Math.max(1, ids.size * 0.6))
}
/** Voraussichtliche Dauer in Sekunden: Median der letzten fünf vergleichbaren Einheiten, sonst Schätzung */
export function expectedDuration(t: Template, sessions: Session[], activities: Activity[], st: Pick<Settings, 'rest'>): { sec: number; measured: boolean } {
  const past = [...doneSessions(sessions).filter(s => s.templateId === t.id && !s.shortened).map(s => ({ at: s.startedAt, d: s.duration - (s.warm?.sec ?? 0) - (s.cool?.sec ?? 0) })), ...activities.filter(a => a.templateId === t.id).map(a => ({ at: a.startedAt, d: a.duration }))]
    .filter(x => x.d > 300).sort((a, b) => b.at - a.at).slice(0, 5).map(x => x.d).sort((a, b) => a - b)
  if (past.length) return { sec: past[Math.floor(past.length / 2)], measured: true }
  if (t.sport !== 'strength') {
    const iv = t.endurance?.intervals
    return { sec: iv ? iv.warm + iv.cool + iv.reps * (iv.work + iv.rest) : (t.endurance?.min ?? 45) * 60, measured: false }
  }
  return { sec: t.items.reduce((a, i) => a + 90 + i.sets.reduce((b, s) => b + 40 + (s.rest ?? i.rest ?? st.rest[s.type]), 0), 0), measured: false }
}

/* ---------- Woche ---------- */
export interface WeekSum { strength: number; endurance: number; total: number; time: number; km: number; runKm: number; rideKm: number; elevation: number; volume: number; enduranceTime: number }
export function summarize(sessions: Session[], activities: Activity[], from: string, to: string, bwVolume = false): WeekSum {
  const s = doneSessions(sessions).filter(x => { const d = dayKey(x.startedAt); return d >= from && d <= to })
  const a = activities.filter(x => x.day >= from && x.day <= to)
  const sum = (l: Activity[], f: (x: Activity) => number | null | undefined) => l.reduce((n, x) => n + (f(x) ?? 0), 0)
  const et = sum(a, x => x.duration)
  return {
    strength: s.length, endurance: a.filter(x => x.kind !== MOBILITY).length, total: s.length + a.length, time: s.reduce((n, x) => n + x.duration, 0) + et, enduranceTime: sum(a.filter(x => x.kind !== MOBILITY), x => x.duration),
    km: sum(a, x => x.distance) / 1000, runKm: sum(a.filter(x => x.sport === 'run'), x => x.distance) / 1000, rideKm: sum(a.filter(x => x.sport === 'ride'), x => x.distance) / 1000,
    elevation: sum(a, x => x.elevation), volume: s.reduce((n, x) => n + sessionStats(x, bwVolume).workVolume, 0),
  }
}
export const inBreak = (breaks: Break[], day: string) => breaks.some(b => day >= b.from && day <= b.to)
/** Ziel einer Woche: eigenes Wochenziel, sonst die Trainingstage aus dem Profil */
export const goalFor = (goals: WeekGoal[], id: string, st: Settings) => goals.find(g => g.id === id)?.units ?? st.daysPerWeek
/** Serie voller Wochen. Wochen, die ganz oder überwiegend in einer Trainingspause liegen, werden übersprungen statt gewertet. */
export function streak(sessions: Session[], activities: Activity[], breaks: Break[], goal: (monday: string) => number, today = dayKey()): number {
  let mon = weekStart(today); let n = 0
  const count = (m: string) => summarize(sessions, activities, m, addDays(m, 6)).total
  const paused = (m: string) => Array.from({ length: 7 }, (_, i) => addDays(m, i)).filter(d => inBreak(breaks, d)).length >= 4
  if (count(mon) >= goal(mon)) n++
  for (let i = 0; i < 520; i++) {
    mon = addDays(mon, -7)
    if (paused(mon)) continue
    if (count(mon) >= goal(mon) && count(mon) > 0) n++
    else break
  }
  return n
}

/* ---------- Muskelgruppen ---------- */
export interface MuscleStat { muscle: string; sets: number; secondary: number; volume: number; last: number | null }
export function muscleStats(sessions: Session[], from: number, to: number, bwVolume = false): MuscleStat[] {
  const m = new Map<string, MuscleStat>()
  const get = (k: string) => { let x = m.get(k); if (!x) m.set(k, (x = { muscle: k, sets: 0, secondary: 0, volume: 0, last: null })); return x }
  for (const s of doneSessions(sessions)) for (const ex of s.exercises) {
    const wk = ex.sets.filter(x => x.done && isWork(x)); if (!wk.length) continue
    const p = get(ex.primary); p.last = Math.max(p.last ?? 0, s.startedAt)
    if (s.startedAt < from || s.startedAt > to) continue
    p.sets += wk.length; p.volume += wk.reduce((a, x) => a + setVolume(x, ex, bwVolume ? s.bodyWeight : 0), 0)
    ex.secondary.forEach(q => { get(q).secondary += wk.length })
  }
  return [...m.values()].sort((a, b) => b.sets - a.sets || b.secondary - a.secondary)
}

/* ---------- Ausdauer ---------- */
export const BEST_DIST = [1000, 5000, 10000, 21097.5, 42195]
export const DIST_LABEL: Record<string, string> = { '1000': '1 km', '5000': '5 km', '10000': '10 km', '21097.5': 'Halbmarathon', '42195': 'Marathon' }
/** Bestzeit über eine Distanz: gemessene Teilstrecke aus GPS, sonst die Gesamtzeit einer mindestens so langen Einheit, höchstens 3 % länger */
export function bestTime(acts: Activity[], dist: number): { sec: number; act: Activity } | null {
  let b: { sec: number; act: Activity } | null = null
  for (const a of acts) {
    const d = a.distance ?? 0
    const sec = a.best?.[String(dist)] ?? (d >= dist * 0.998 && d <= dist * 1.03 ? (a.moving ?? a.duration) * Math.min(1, dist / d) : null)
    if (sec && (!b || sec < b.sec)) b = { sec, act: a }
  }
  return b
}
export const speedOf = (a: Activity) => a.avgSpeed ?? (a.distance && (a.moving ?? a.duration) ? a.distance / (a.moving ?? a.duration) : null)

/* ---------- Plan ---------- */
export type PlanState = 'done' | 'open' | 'missed' | 'rest'
export function planState(p: PlanEntry, today = dayKey()): PlanState {
  if (p.sessionId || p.activityId) return 'done'
  if (p.rest) return 'rest'
  return p.date < today ? 'missed' : 'open'
}
export const liveDuration = (s: Session) => (s.status === 'active' ? elapsed(s) : s.duration)
