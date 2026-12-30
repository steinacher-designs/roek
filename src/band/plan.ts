import type { FiveMin, BandSet } from '../../band/link/client.js'
import { makeCore } from '../../band/simulator/core.gen.js'
import { nextFocus } from '../lib/active'
import { kg, unitFor } from '../lib/format'
import type { Session, SessionExercise, WSet } from '../lib/types'

/* Reine Funktionen: Trainingsplan fürs Armband und Auswertung seiner Werte */
export interface Step { ex: string; set: string; done: boolean; line: BandSet }

const amount = (x: WSet, e: SessionExercise) => {
  if (e.kind === 'time') return x.time ? `${x.time} s` : ''
  if (e.kind === 'distance') return x.dist ? `${x.dist} m` : ''
  if (x.reps) return `${x.reps} Wdh.`
  return x.repMin && x.repMax && x.repMin !== x.repMax ? `${x.repMin}-${x.repMax} Wdh.` : x.repMax || x.repMin ? `${x.repMax || x.repMin} Wdh.` : ''
}
/** Alle Sätze in der Reihenfolge, in der sie drankommen: erledigte zuerst, dann die offenen samt Wechsel im Supersatz */
export function steps(s: Session, rest: (x: WSet, e: SessionExercise) => number, ghost: (x: WSet, e: SessionExercise) => WSet | undefined = () => undefined): Step[] {
  // Leere Felder zeigt RØK am Handy als Vorwert vom letzten Mal und übernimmt sie beim Abhaken. Am Armband steht dasselbe.
  const full = (x: WSet, e: SessionExercise): WSet => { const g = x.done ? undefined : ghost(x, e); return g ? { ...x, weight: x.weight ?? g.weight, reps: x.reps ?? (x.repMax || x.repMin ? null : g.reps), time: x.time ?? g.time, dist: x.dist ?? g.dist } : x }
  const line = (e: SessionExercise, x0: WSet, pause: number): BandSet => { const same = e.sets.filter(y => y.type === x0.type); const x = full(x0, e); return { name: e.name, kind: x.type, of: `${same.indexOf(x0) + 1}/${same.length}`, weight: e.kind === 'weight' && x.weight != null ? kg(x.weight, unitFor(e.exerciseId)) : '', reps: amount(x, e), rest: pause } }
  const out: Step[] = s.exercises.flatMap(e => e.sets.filter(x => x.done).map(x => ({ e, x }))).sort((a, b) => (a.x.doneAt ?? 0) - (b.x.doneAt ?? 0)).map(({ e, x }) => ({ ex: e.id, set: x.id, done: true, line: line(e, x, 0) }))
  const c = structuredClone(s); let f = c.exercises.some(e => e.id === c.focus && e.sets.some(x => !x.done)) ? c.focus! : c.exercises.find(e => e.sets.some(x => !x.done))?.id
  for (let n = out.length; f && n < 128; n++) {
    const e = c.exercises.find(y => y.id === f)!; const x = e.sets.find(y => !y.done); if (!x) break; x.done = true; const nf = nextFocus(c, e.id); const orig = s.exercises.find(y => y.id === e.id)!; const ox = orig.sets.find(y => y.id === x.id)!
    out.push({ ex: e.id, set: x.id, done: false, line: line(orig, ox, nf.superset ? 0 : rest(ox, orig)) }); f = c.exercises.some(y => y.sets.some(z => !z.done)) ? nf.focus : undefined
  }
  return out
}
/** Ändert sich, sobald das Armband einen neuen Plan braucht. Bloßes Abhaken in der geplanten Reihenfolge zählt nicht. */
export const signature = (l: Step[]) => l.map(x => `${x.set}:${x.line.weight}:${x.line.reps}`).join('|')
export const shortId = (id: string) => id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 10)

/* ---------- Tageswerte ---------- */
const noop = () => 0
const { RBA } = makeCore({ g: {}, conv: noop }, {}, noop, noop, noop, noop)
export const dayKeyOf = (k: number) => new Date(k * 864e5).toISOString().slice(0, 10)
export const dayNo = (ms = Date.now()) => Math.floor((ms - new Date(ms).getTimezoneOffset() * 60e3) / 864e5)
export interface DayValues { date: string; steps: number | null; sleep: number | null; from: string | null; to: string | null; rhr: number | null; pulse: (number | null)[]; worn: number; /** Minuten seit 18 Uhr */ bed?: number | null; wake?: number | null; /** Ruhiger Anteil der Nacht in % */ eff?: number | null; /** Minuten mit zügigem Gehen oder mehr */ amin?: number | null; hrv?: number | null; nap?: { from: string; to: string; h: number } | null }
const clock = (i: number) => { const m = (18 * 60 + i * 5) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` }
/** Mögliches Nickerchen zwischen 11 und 20 Uhr: mindestens 25 Minuten ganz ruhig und mit einem Puls nahe am Ruhepuls. Ob es Schlaf war, bestätigst du selbst. */
export function napOf(day: FiveMin[], rhr: number | null): DayValues['nap'] {
  if (!rhr) return null; let best: [number, number] | null = null; let a = -1
  for (let i = 132; i <= 240; i++) { const x = i < 240 ? day[i] : null; const calm = !!x && x[0] === 0 && x[1] <= 7 && (!x[2] || x[2] <= rhr + 9); if (calm) { if (a < 0) a = i } else { if (a >= 0 && (!best || i - a > best[1] - best[0])) best = [a, i]; a = -1 } }
  if (!best || best[1] - best[0] < 5 || best[1] - best[0] > 36) return null; const p = day.slice(best[0], best[1]).filter(x => x?.[2]); if (p.length < 2) return null; const t = (i: number) => clock((i + 72) % 288); return { from: t(best[0]), to: t(best[1]), h: Math.round(((best[1] - best[0]) / 12) * 100) / 100 }
}
/** Ein Tag aus 288 Fünf-Minuten-Werten. Die Nacht zählt zum Tag des Aufwachens und braucht den Vortag. */
export function dayValues(k: number, day: FiveMin[], before: FiveMin[]): DayValues {
  const some = day.filter(Boolean).length; const night = [...before.slice(216), ...day.slice(0, 144)]; const s = RBA.sleep(night); const worn = RBA.worn(day).filter(Boolean).length
  const pulse = Array.from({ length: 24 }, (_, h) => { const v = day.slice(h * 12, h * 12 + 12).flatMap(x => (x && x[2] ? [x[2]] : [])); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null })
  const rhr = RBA.rest(night, s); const span = s ? (s.b - s.a) * 5 : 0; const beats = s ? night.slice(s.a, s.b).flatMap(x => (x?.[3] ? [x[3]] : [])).sort((a, b) => a - b) : []
  const amin = day.reduce((n, x) => n + (x && x[0] >= 300 ? Math.min(5, x[0] / 100) : 0), 0)
  return { bed: s ? s.a * 5 : null, wake: s ? s.b * 5 : null, eff: span ? Math.min(100, Math.round((s!.min / span) * 100)) : null, amin: worn >= 60 ? Math.round(amin) : null, hrv: beats.length >= 5 ? beats[beats.length >> 1] : null, nap: napOf(day, rhr), date: dayKeyOf(k), steps: some ? day.reduce((n, x) => n + (x?.[0] ?? 0), 0) : null, sleep: s ? Math.round((s.min / 60) * 100) / 100 : null, from: s ? clock(s.a) : null, to: s ? clock(s.b) : null, rhr, pulse, worn: worn * 5 }
}
/** Pulswerte eines Trainings. Nullen bedeuten, dass keine verlässliche Messung möglich war. */
export function pulseStats(hr: number[]): { avgHr: number | null; maxHr: number | null; share: number } { const v = hr.filter(x => x > 0); const share = hr.length ? v.length / hr.length : 0; return v.length >= 4 && share >= 0.3 ? { avgHr: Math.round(v.reduce((a, b) => a + b, 0) / v.length), maxHr: Math.max(...v), share } : { avgHr: null, maxHr: null, share } }
/** Passendes Training: gleiche Kennung, sonst mindestens die Hälfte der Zeit gemeinsam */
export function matchSession<T extends Pick<Session, 'id' | 'startedAt' | 'endedAt' | 'duration'>>(w: { id: string; start: number; end: number }, l: T[]): T | null {
  const same = l.find(s => shortId(s.id) === w.id); if (same) return same; const a = w.start * 1000; const b = w.end * 1000; let best: T | null = null; let most = 0
  for (const s of l) { const e = s.endedAt ?? s.startedAt + s.duration * 1000; const o = Math.min(b, e) - Math.max(a, s.startedAt); if (o > most && o >= Math.min(b - a, e - s.startedAt) / 2) { most = o; best = s } } return best
}
