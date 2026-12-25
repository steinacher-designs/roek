import type { Activity, BodyEntry, Session } from './types'
import { isWork } from './calc'
import { dayKey } from './format'

/* Grobe Schätzung aus Trainingshistorie, Belastung und vergangener Zeit. Keine Messung. */
export type RecState = 'fresh' | 'almost' | 'tired'
export interface Rec { muscle: string; state: RecState; load: number; last: number | null }
export const REC_LABEL: Record<RecState, string> = { fresh: 'Erholt', almost: 'Fast erholt', tired: 'Noch beansprucht' }
const H = 36e5
/** Halbwertszeit der Ermüdung in Stunden. Große Muskeln brauchen länger. */
const HALF: Record<string, number> = { Quadrizeps: 32, Beinbeuger: 32, Gesäß: 32, 'Unterer Rücken': 34, Brust: 30, Latissimus: 30, 'Oberer Rücken': 28, Schultern: 26, Bizeps: 23, Trizeps: 23, Waden: 22, Unterarme: 20, Bauch: 20, Adduktoren: 28, Nacken: 24 }
const LEGS: Record<string, [string, number][]> = {
  run: [['Quadrizeps', 0.8], ['Waden', 1], ['Beinbeuger', 0.7], ['Gesäß', 0.6]], ride: [['Quadrizeps', 1], ['Gesäß', 0.6], ['Beinbeuger', 0.4], ['Waden', 0.3]],
  Wandern: [['Quadrizeps', 0.5], ['Waden', 0.5], ['Gesäß', 0.4]], Schwimmen: [['Latissimus', 0.8], ['Schultern', 0.8], ['Trizeps', 0.4]], Rudern: [['Oberer Rücken', 0.8], ['Latissimus', 0.6], ['Quadrizeps', 0.5]], Skitour: [['Quadrizeps', 0.8], ['Waden', 0.6], ['Gesäß', 0.5]], Langlaufen: [['Quadrizeps', 0.5], ['Trizeps', 0.4], ['Latissimus', 0.4]], Klettern: [['Unterarme', 1], ['Latissimus', 0.7], ['Bizeps', 0.5]],
}
export function recovery(sessions: Session[], activities: Activity[], body: BodyEntry[], o: { now?: number; maxHr?: number | null } = {}): Rec[] {
  const now = o.now ?? Date.now(); const from = now - 8 * 24 * H; const m = new Map<string, Rec>()
  const today = dayKey(now); const v = (k: string) => body.find(b => b.key === k && b.date === today)?.value
  // Freiwillige Angaben verschieben die Schätzung nur leicht
  const sleep = v('c:sleep') ?? v('sleep'); const slow = (sleep != null && sleep < 6 ? 1.12 : 1) * (v('c:energy') === 1 ? 1.1 : v('c:energy') === 3 ? 0.95 : 1); const sore = v('c:sore')
  const add = (muscle: string, stim: number, at: number) => { const r = m.get(muscle) ?? { muscle, state: 'fresh' as RecState, load: 0, last: null }; r.last = Math.max(r.last ?? 0, at); r.load += stim * 0.5 ** ((now - at) / H / ((HALF[muscle] ?? 26) * slow)); m.set(muscle, r) }
  for (const s of sessions) {
    const at = s.endedAt ?? s.startedAt; if (s.status !== 'done' || at < from || at > now) continue
    for (const e of s.exercises) {
      const st = e.sets.filter(x => x.done && isWork(x)).reduce((n, x) => n + (x.type === 'F' || x.rir === 0 ? 1.25 : (x.rir ?? 2) >= 4 ? 0.7 : 1), 0); if (!st) continue
      add(e.primary, st, at); e.secondary.forEach(q => add(q, st * 0.4, at))
    }
  }
  for (const a of activities) {
    const at = a.startedAt + a.duration * 1000; if (at < from || at > now) continue; const l = LEGS[a.kind ?? a.sport] ?? LEGS[a.sport]; if (!l) continue
    const hard = a.avgHr && o.maxHr ? (a.avgHr / o.maxHr > 0.85 ? 1.4 : a.avgHr / o.maxHr < 0.68 ? 0.75 : 1) : 1
    l.forEach(([q, f]) => add(q, Math.min(10, (a.duration / 3600) * 5 * f * hard), at))
  }
  return [...m.values()].map(r => { const x = r.load * (sore === 3 ? 1.35 : sore === 1 ? 0.9 : 1); return { ...r, state: (x > 4 ? 'tired' : x > 1.8 ? 'almost' : 'fresh') as RecState } }).sort((a, b) => b.load - a.load)
}
