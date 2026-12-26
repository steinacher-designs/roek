import type { Exercise, Session, Settings } from './types'
import { exercisePoints } from './stats'
import { addDays, dayKey } from './format'

const DAY = 864e5
export const deloading = (s: Pick<Settings, 'deload'>, day = dayKey()) => !!s.deload && day >= s.deload.from && day <= s.deload.to
/** Leichte Woche nur vorschlagen, wenn nach mehreren vollen Wochen mehrere Übungen stehen. Liefert die betroffenen Übungen. */
export function stalled(sessions: Session[], ex: Map<string, Exercise>, s: Pick<Settings, 'deload' | 'deloadAsked'>, now = Date.now()): string[] {
  if (deloading(s, dayKey(new Date(now))) || (s.deloadAsked && now - s.deloadAsked < 21 * DAY) || (s.deload && now - Date.parse(s.deload.to) < 35 * DAY)) return []
  const done = sessions.filter(x => x.status === 'done' && x.sport === 'strength' && !x.adapt?.ease && x.startedAt > now - 63 * DAY).sort((a, b) => a.startedAt - b.startedAt)
  // Erst nach vier Wochen Training am Stück. Wer gerade pausiert hat, ist schon erholt.
  const late = done.filter(x => x.startedAt > now - 28 * DAY); if (late.length < 8 || now - late[late.length - 1].startedAt > 7 * DAY) return []
  for (let i = 1; i < late.length; i++) if (late[i].startedAt - late[i - 1].startedAt > 8 * DAY) return []
  const ids = new Set(late.flatMap(x => x.exercises.filter(e => e.kind === 'weight').map(e => e.exerciseId))); let seen = 0; const out: { name: string; n: number }[] = []
  for (const id of ids) {
    const p = exercisePoints(done, id).filter(x => x.e1rm); if (p.length < 5) continue; seen++
    const best = (l: typeof p) => Math.max(...l.map(x => x.e1rm!)); if (best(p.slice(-3)) <= best(p.slice(0, -3)) * 1.001) out.push({ name: ex.get(id)?.de ?? id, n: p.length })
  }
  return out.length >= 3 && out.length >= seen / 2 ? out.sort((a, b) => b.n - a.n).map(x => x.name) : []
}
export const deloadWeek = (from = dayKey()) => ({ from, to: addDays(from, 6) })
