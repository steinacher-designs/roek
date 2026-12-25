import type { Flow, RoutineStep, Session, Template } from './types'
import { moveById } from '../data/moves'
import { clock, num } from './format'

export type FlowItem = { step: RoutineStep; round: number; side: 'links' | 'rechts' | null; rest?: boolean }
/** Durchgänge und Seiten einzeln auflisten. Nur zeitbasierte Übungen wechseln die Seite von selbst. */
export function expand(steps: RoutineStep[]): FlowItem[] {
  const out: FlowItem[] = []
  steps.forEach((s, k) => { const n = Math.max(1, s.rounds || 1); for (let r = 1; r <= n; r++) { if (s.side && s.mode === 'time') { out.push({ step: s, round: r, side: 'links' }, { step: s, round: r, side: 'rechts' }) } else out.push({ step: s, round: r, side: null }); if (s.rest && (r < n || k < steps.length - 1)) out.push({ step: s, round: r, side: null, rest: true }) } })
  return out
}
const REP = 3; const SWAP = 8
export const stepSec = (s: RoutineStep) => { const one = s.mode === 'time' ? s.sec ?? 0 : s.mode === 'dist' ? s.sec ?? Math.round((s.dist ?? 0) / 2.8) : (s.reps ?? 0) * REP; return Math.max(1, s.rounds || 1) * (one * (s.side ? 2 : 1) + (s.rest ?? 0)) }
/** Geschätzte Dauer in Sekunden, mit kurzen Wechseln */
export const routineSec = (t: Pick<Template, 'steps'> | undefined | null) => (t?.steps?.length ? t.steps.reduce((n, s) => n + stepSec(s) + SWAP, 0) : 0)
export function stepText(s: RoutineStep): string {
  const a = s.mode === 'time' ? ((s.sec ?? 0) >= 60 && (s.sec ?? 0) % 60 === 0 ? `${(s.sec ?? 0) / 60} min` : (s.sec ?? 0) > 60 ? `${clock(s.sec!)} min` : `${s.sec ?? 0} s`) : s.mode === 'dist' ? ((s.dist ?? 0) >= 1000 ? `${num((s.dist ?? 0) / 1000, 2)} km` : `${s.dist ?? 0} m`) : `${s.reps ?? 0} Wdh.`
  return `${(s.rounds || 1) > 1 ? `${s.rounds} × ` : ''}${a}${s.side ? ' je Seite' : ''}`
}
export const extras = (s: RoutineStep) => [s.speed ? `${num(s.speed, 1)} km/h` : null, s.level ? `Widerstand ${num(s.level)}` : null, s.intensity || null, s.gear && s.gear !== s.name ? s.gear : null].filter(Boolean).join(', ')
export const howTo = (s: RoutineStep) => s.how || (s.move ? moveById.get(s.move)?.how : undefined) || null

/* ---------- Ablauf ---------- */
export const flowOf = (t: Template, role: Flow['role']): Flow => ({ role, id: t.id, name: t.name, steps: structuredClone(t.steps ?? []), i: 0, startedAt: Date.now(), endsAt: null, left: null, done: 0, skipped: 0 })
/** Zeit für den aktuellen Schritt setzen. Bei Wiederholungen gibt es keine Uhr, nur die Bestätigung. */
export function arm(f: Flow, now = Date.now()) {
  const it = expand(f.steps)[f.i]; f.fired = false; f.left = null
  if (!it) { f.endsAt = null; return } const sec = it.rest ? it.step.rest ?? 0 : it.step.mode === 'time' ? it.step.sec ?? 0 : 0; f.total = sec; f.endsAt = sec ? now + sec * 1000 : null
}
export const flowLeft = (f: Flow, now = Date.now()) => (f.left != null ? f.left : f.endsAt ? Math.max(0, (f.endsAt - now) / 1000) : 0)
/** Abschnitt beenden und mit seiner Dauer am Training vermerken. Sätze, Volumen und Rekorde bleiben davon unberührt. */
export function closeFlow(s: Session, now = Date.now()) {
  const f = s.flow; if (!f) return; const total = f.steps.length
  const rec = { id: f.id, name: f.name, sec: Math.max(0, Math.round((now - f.startedAt - (s.pausedMs - (f.paused0 ?? 0)) - (s.pausedAt ? now - s.pausedAt : 0)) / 1000)), done: Math.min(total, f.done), total }
  if (f.done > 0) { if (f.role === 'cool') s.cool = rec; else s.warm = rec }
  s.flow = null
}
