import type { Activity, Award, Benchmark, Exercise, PlanEntry, Session } from './types'
import { db } from './db'
import { isWork, sessionStats } from './calc'
import { addDays, clock, dayKey, num, uid, kg, unitFor, weekStart } from './format'
import { bestTime, doneSessions, records } from './stats'

export interface Facts { sessions: Session[]; activities: Activity[]; plan: PlanEntry[]; benchmarks: Benchmark[]; weekGoal: (monday: string) => number; exercises: Map<string, Exercise> }
export interface Def { key: string; name: string; detail: string; symbol: string; target: number; unit: string; value: (f: Facts) => { v: number; at?: number; sessionId?: string } }

const events = (f: Facts) => [...doneSessions(f.sessions).map(s => ({ at: s.startedAt, id: s.id, d: s.duration })), ...f.activities.map(a => ({ at: a.startedAt, id: a.id, d: a.duration }))].sort((a, b) => a.at - b.at)
/** Zeitpunkt, an dem eine Summe erstmals den Zielwert erreicht */
function cumulative<T extends { startedAt: number; id: string }>(list: T[], val: (x: T) => number, target: number) {
  let v = 0; let at: number | undefined; let id: string | undefined
  for (const x of [...list].sort((a, b) => a.startedAt - b.startedAt)) { v += val(x); if (at == null && v >= target) { at = x.startedAt; id = x.id } }
  return { v, at, sessionId: id }
}
const count = (target: number) => (f: Facts) => { const e = events(f); return { v: e.length, at: e[target - 1]?.at, sessionId: e[target - 1]?.id } }
const weeks = (f: Facts) => {
  const m = new Map<string, { n: number; at: number }>()
  for (const e of events(f)) { const k = weekStart(dayKey(e.at)); const x = m.get(k) ?? { n: 0, at: 0 }; x.n++; if (x.n === f.weekGoal(k)) x.at = e.at; m.set(k, x) }
  return m
}
const run = (f: Facts) => f.activities.filter(a => a.sport === 'run')

export const CORE: Def[] = [
  { key: 'foundation', name: 'Foundation', detail: '10 absolvierte Einheiten', symbol: 'blocks', target: 10, unit: 'Einheiten', value: count(10) },
  { key: 'consistency', name: 'Consistency', detail: 'Vier volle Trainingswochen in Folge', symbol: 'bars', target: 4, unit: 'Wochen', value: f => {
    const m = weeks(f); let best = 0; let n = 0; let at: number | undefined; let prev = ''
    for (const k of [...m.keys()].sort()) { const x = m.get(k)!; n = x.n >= f.weekGoal(k) ? (prev && addDays(prev, 7) === k ? n + 1 : 1) : 0; prev = n ? k : ''; if (n > best) best = n; if (n === 4 && !at) at = x.at }
    return { v: best, at }
  } },
  { key: 'iron100', name: 'Iron 100', detail: '100 kg in einem Arbeitssatz', symbol: 'plate', target: 100, unit: 'kg', value: f => {
    let v = 0; let at: number | undefined; let sessionId: string | undefined
    for (const s of doneSessions(f.sessions).sort((a, b) => a.startedAt - b.startedAt)) for (const e of s.exercises) if (e.kind === 'weight' && ['Langhantel', 'Trap-Bar', 'SZ-Stange'].includes(e.equipment)) for (const x of e.sets) if (x.done && isWork(x) && (x.weight ?? 0) > v) { v = x.weight!; if (v >= 100 && !at) { at = s.startedAt; sessionId = s.id } }
    return { v, at, sessionId }
  } },
  { key: 'endurance', name: 'Endurance', detail: '100 gelaufene Kilometer', symbol: 'path', target: 100, unit: 'km', value: f => { const c = cumulative(run(f), a => (a.distance ?? 0) / 1000, 100); return { ...c } } },
  { key: 'hybrid', name: 'Hybrid', detail: 'Eine volle Planwoche mit Kraft und Ausdauer', symbol: 'cross', target: 1, unit: 'Woche', value: f => {
    const m = new Map<string, PlanEntry[]>(); f.plan.filter(p => !p.rest && !p.skipped).forEach(p => { const k = weekStart(p.date); m.set(k, [...(m.get(k) ?? []), p]) })
    for (const k of [...m.keys()].sort()) { const l = m.get(k)!; if (l.length > 1 && l.every(p => p.sessionId || p.activityId) && l.some(p => p.sessionId) && l.some(p => p.activityId)) return { v: 1, at: Math.max(...l.map(p => f.sessions.find(s => s.id === p.sessionId)?.startedAt ?? f.activities.find(a => a.id === p.activityId)?.startedAt ?? 0)) || undefined } }
    return { v: 0 }
  } },
  { key: 'veteran', name: 'Veteran', detail: '100 absolvierte Einheiten', symbol: 'chevrons', target: 100, unit: 'Einheiten', value: count(100) },
  { key: 'tonnage', name: 'Tonnage', detail: '100 Tonnen Arbeitsvolumen', symbol: 'weight', target: 100, unit: 't', value: f => cumulative(doneSessions(f.sessions), s => sessionStats(s).workVolume / 1000, 100) },
  { key: 'halbmarathon', name: 'Halbmarathon', detail: '21,1 km in einem Lauf', symbol: 'half', target: 21.1, unit: 'km', value: f => { const l = run(f); const x = l.filter(a => (a.distance ?? 0) >= 21090).sort((a, b) => a.startedAt - b.startedAt)[0]; return { v: Math.max(0, ...l.map(a => (a.distance ?? 0) / 1000)), at: x?.startedAt, sessionId: x?.id } } },
  { key: 'century', name: 'Century', detail: '100 km in einer Fahrt', symbol: 'wheel', target: 100, unit: 'km', value: f => { const l = f.activities.filter(a => a.sport === 'ride'); const x = l.filter(a => (a.distance ?? 0) >= 1e5).sort((a, b) => a.startedAt - b.startedAt)[0]; return { v: Math.max(0, ...l.map(a => (a.distance ?? 0) / 1000)), at: x?.startedAt, sessionId: x?.id } } },
  { key: 'ascent', name: 'Ascent', detail: '10.000 Höhenmeter', symbol: 'peak', target: 10000, unit: 'm', value: f => cumulative(f.activities, a => a.elevation ?? 0, 10000) },
  { key: 'progress', name: 'Progress', detail: '25 persönliche Rekorde', symbol: 'steps', target: 25, unit: 'Rekorde', value: f => { const r = records(f.sessions); return { v: r.length, at: r[24]?.at, sessionId: r[24]?.sessionId } } },
  { key: 'hours', name: 'Hundert Stunden', detail: '100 Stunden Trainingszeit', symbol: 'dial', target: 100, unit: 'h', value: f => cumulative([...doneSessions(f.sessions), ...f.activities].map(x => ({ startedAt: x.startedAt, id: x.id, d: x.duration })), x => x.d / 3600, 100) },
]

/* ---------- Benchmarks ---------- */
/** 40 → 100 im Abstand von 10 ergibt 50, 60, …, 100 */
export function milestones(b: Pick<Benchmark, 'recurring' | 'start' | 'interval' | 'target' | 'type'>, reached = 0): number[] {
  if (!b.recurring || !b.interval || b.interval <= 0) return [b.target]
  const out: number[] = []; const r = (v: number) => Math.round(v * 100) / 100
  const end = Math.max(b.target, reached >= b.target ? r(b.start + (Math.floor((reached - b.start) / b.interval) + 1) * b.interval) : 0)
  for (let v = r(b.start + b.interval); v <= end + 1e-9 && out.length < 200; v = r(v + b.interval)) out.push(v)
  return out
}
export const lowerIsBetter = (b: Pick<Benchmark, 'type'> & { exerciseId?: string | null }) => b.type === 'time'
/** Erreichte Werte in zeitlicher Folge */
export function benchSeries(b: Benchmark, f: Facts): { v: number; at: number; id: string }[] {
  const out: { v: number; at: number; id: string }[] = []
  const acts = f.activities.filter(a => !b.sport || a.sport === b.sport).sort((a, z) => a.startedAt - z.startedAt)
  if (b.type === 'weight' || b.type === 'reps') {
    for (const s of doneSessions(f.sessions).sort((a, z) => a.startedAt - z.startedAt)) for (const e of s.exercises) if (e.exerciseId === b.exerciseId) for (const x of e.sets) {
      if (!x.done || (!b.includeWarmup && !isWork(x)) || (x.reps ?? 0) < (b.type === 'weight' ? b.minReps : 1)) continue
      out.push({ v: b.type === 'weight' ? x.weight ?? 0 : x.reps ?? 0, at: s.startedAt, id: s.id })
    }
  } else if (b.type === 'time') acts.forEach(a => { const t = bestTime([a], b.distance ?? 5000); if (t) out.push({ v: t.sec, at: a.startedAt, id: a.id }) })
  else if (b.type === 'distance') acts.forEach(a => out.push({ v: (a.distance ?? 0) / 1000, at: a.startedAt, id: a.id }))
  else if (b.type === 'totalDistance') { let v = 0; acts.forEach(a => { v += (a.distance ?? 0) / 1000; out.push({ v, at: a.startedAt, id: a.id }) }) }
  else if (b.type === 'sessions') events(f).forEach((e, i) => out.push({ v: i + 1, at: e.at, id: e.id }))
  else { const m = new Map<string, number>(); events(f).forEach(e => { const k = weekStart(dayKey(e.at)); const n = (m.get(k) ?? 0) + 1; m.set(k, n); out.push({ v: n, at: e.at, id: e.id }) }) }
  return out
}
export function benchValue(b: Benchmark, f: Facts): number | null {
  const s = benchSeries(b, f).map(x => x.v); return s.length ? (lowerIsBetter(b) ? Math.min(...s) : Math.max(...s)) : null
}
export function fmtBench(b: Pick<Benchmark, 'type'> & { exerciseId?: string | null }, v: number): string {
  switch (b.type) { case 'weight': return kg(v, unitFor(b.exerciseId)); case 'time': return `${clock(v)} min`; case 'distance': case 'totalDistance': return `${num(v, 1)} km`; case 'reps': return `${num(v, 0)} Wdh.`; case 'perWeek': return `${num(v, 0)} pro Woche`; default: return `${num(v, 0)} Einheiten` }
}
const benchSymbol: Record<Benchmark['type'], string> = { weight: 'plate', reps: 'steps', time: 'dial', distance: 'path', totalDistance: 'path', sessions: 'blocks', perWeek: 'bars' }

/** Alle verdienten Auszeichnungen aus den Trainingsdaten bestimmen. Der Schlüssel ist eindeutig und verhindert Doppelungen. */
export function earned(f: Facts): Omit<Award, 'id' | 'serial'>[] {
  const out: Omit<Award, 'id' | 'serial'>[] = []
  for (const d of CORE) { const r = d.value(f); if (r.v >= d.target) out.push({ key: `core:${d.key}`, name: d.name, detail: d.detail, value: `${num(d.target, 1)} ${d.unit}`, symbol: d.symbol, date: r.at ?? Date.now(), sessionId: r.sessionId ?? null }) }
  for (const b of f.benchmarks) {
    const s = benchSeries(b, f); if (!s.length) continue
    const low = lowerIsBetter(b); const top = low ? Math.min(...s.map(x => x.v)) : Math.max(...s.map(x => x.v))
    for (const m of milestones(b, low ? 0 : top)) {
      const hit = s.find(x => (low ? x.v <= m : x.v >= m)); if (!hit) continue
      out.push({ key: `bm:${b.id}:${m}`, name: b.name, detail: b.type === 'weight' && b.minReps > 1 ? `${fmtBench(b, m)} für mindestens ${b.minReps} Wiederholungen` : `Meilenstein ${fmtBench(b, m)}`, value: fmtBench(b, m), symbol: benchSymbol[b.type], date: hit.at, sessionId: hit.id, pr: fmtBench(b, top), benchmarkId: b.id })
    }
  }
  return out
}
/** Abgleich mit dem Archiv: Neues ergänzen, nicht mehr Belegtes entfernen, Seriennummern behalten. Liefert neu Freigeschaltetes. */
export async function syncAwards(f: Facts): Promise<Award[]> {
  const want = earned(f).sort((a, b) => a.date - b.date)
  return db.transaction('rw', db.awards, db.meta, async () => {
    const have = await db.awards.toArray(); const keys = new Map(want.map(a => [a.key, a])); const fresh: Award[] = []
    for (const a of have) { const n = keys.get(a.key); if (!n) await db.awards.delete(a.id); else if (n.date !== a.date || n.pr !== a.pr || n.name !== a.name) await db.awards.update(a.id, { date: n.date, pr: n.pr, name: n.name, detail: n.detail, sessionId: n.sessionId }) }
    const known = new Set(have.map(a => a.key))
    let serial = Math.max(0, ((await db.meta.get('serial'))?.value as number) ?? 0, ...have.map(a => a.serial))
    for (const a of want) if (!known.has(a.key)) { const x = { ...a, id: a.key, serial: ++serial }; await db.awards.put(x); fresh.push(x) }
    await db.meta.put({ id: 'serial', value: serial })
    return fresh
  })
}
export const newBench = (p: Partial<Benchmark>): Benchmark => ({ id: uid(), type: 'weight', name: 'Bankdrücken', exerciseId: 'bankdruecken', sport: null, start: 40, interval: 10, target: 100, minReps: 1, includeWarmup: false, distance: 5000, recurring: true, createdAt: Date.now(), ...p })
