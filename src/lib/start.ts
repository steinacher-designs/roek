import type { Exercise, Location, Settings, Template } from './types'
import { alternatives } from './smart'

/* Wochenvorschlag aus den Angaben der Ersteinrichtung. Ohne Angabe wird nichts über den Trainingsstand angenommen. */
type S = Pick<Settings, 'sports' | 'daysPerWeek' | 'prefDays' | 'goal' | 'experience'>
export interface Proposal { id: string; name: string; sub: string; days: (string | null)[] }

/** Gleichmäßig über die gewünschten Tage verteilt. Bleibt Wahl, ist der Sonntag eher frei. */
export function spread(n: number, pref: number[]): number[] {
  const from = [...new Set(pref.length ? pref : [0, 1, 2, 3, 4, 5, 6])].sort((a, b) => a - b); if (n >= from.length) return from
  let best: number[] = []; let low = Infinity
  const cost = (c: number[]) => c.reduce((s, d, i) => s + 1 / ((i + 1 < c.length ? c[i + 1] - d : c[0] + 7 - d) || 7) ** 2, 0) + (c.includes(6) ? 0.2 : 0)
  const pick = (c: number[], i: number) => { if (c.length === n) { const v = cost(c); if (v < low - 1e-9) { low = v; best = c } return } for (let k = i; k <= from.length - (n - c.length); k++) pick([...c, from[k]], k + 1) }
  pick([], 0); return best
}
const LIFT: Record<string, string[][]> = {
  ppl: [[], ['full'], ['upper', 'lower'], ['push', 'pull', 'legs'], ['upper', 'lower', 'upper', 'lower'], ['push', 'pull', 'legs', 'upper', 'lower'], ['push', 'pull', 'legs', 'push', 'pull', 'legs'], ['push', 'pull', 'legs', 'push', 'pull', 'legs', 'full']],
  ul: [[], ['full'], ['upper', 'lower'], ['upper', 'lower', 'full'], ['upper', 'lower', 'upper', 'lower']],
  full: [[], ['full'], ['full', 'full'], ['full', 'full', 'full']],
}
function cardio(n: number, s: S): string[] {
  const { run, ride } = s.sports; const quick = s.experience && s.experience !== 'Einsteiger' ? 'intervall' : 'run'
  const l = run && ride ? ['run', 'cycle', 'longrun', 'cycle', quick, 'cycle', 'run'] : run ? ['run', 'longrun', quick, 'run', 'run', 'run', 'run'] : ['cycle', 'cycle', 'cycle', 'cycle', 'cycle', 'cycle', 'cycle']
  const c = l.slice(0, n); const i = c.indexOf('longrun'); if (i >= 0) c.push(...c.splice(i, 1)); return c // der lange Lauf schließt die Woche ab
}
/** Kraft und Ausdauer im Wechsel */
function mix(a: string[], b: string[]): string[] { const out: string[] = []; for (let i = 0; i < Math.max(a.length, b.length); i++) { if (a[i]) out.push(a[i]); if (b[i]) out.push(b[i]) } const l = out.indexOf('longrun'); if (l >= 0) out.push(...out.splice(l, 1)); return out }
const LABEL: Record<string, string> = { push: 'Push', pull: 'Pull', legs: 'Legs', upper: 'Upper Body', lower: 'Lower Body', full: 'Full Body', run: 'Run', longrun: 'Long Run', intervall: 'Intervalle', cycle: 'Cycle' }

export function proposals(s: S): Proposal[] {
  const { strength, run, ride } = s.sports; const end = run || ride; const free = s.prefDays.length || 7; const n = Math.max(1, Math.min(7, s.daysPerWeek, free)); const at = spread(n, s.prefDays)
  const week = (id: string, name: string, l: string[]): Proposal => {
    const days: (string | null)[] = Array(7).fill(null); l.slice(0, n).forEach((x, i) => { days[at[i]] = `tpl-${x}` })
    const cnt = new Map<string, number>(); l.slice(0, n).forEach(x => cnt.set(x, (cnt.get(x) ?? 0) + 1))
    return { id, name, sub: [...cnt].map(([k, c]) => (c > 1 ? `${c} × ${LABEL[k]}` : LABEL[k])).join(', '), days }
  }
  const out: Proposal[] = []
  if (strength && end) {
    const k = n < 2 ? n : Math.ceil(n / 2); const split = s.experience === 'Einsteiger' || n < 5 ? 'full' : 'ppl'
    out.push(week('hybrid', 'Hybrid', mix(k > 3 ? LIFT.ul[4] : LIFT[split][Math.min(k, 3)], cardio(n - Math.min(k, 4), s))))
    if (n >= 3) { const e = Math.max(1, n - 4); out.push(week('ul', 'Oberkörper und Unterkörper', mix(LIFT.ul[n - e], cardio(e, s)))) }
    if (n >= 2) { const f = Math.min(3, Math.ceil(n * 0.55)); out.push(week('full', 'Ganzkörper', mix(LIFT.full[f], cardio(n - f, s)))) }
    if (n >= 3) { const f = n > 4 ? 2 : 1; out.push(week('endu', 'Schwerpunkt Ausdauer', mix(cardio(n - f, s), LIFT.full[f]))) }
  } else if (strength) {
    if (n <= 3 || s.experience === 'Einsteiger') out.push(week('full', 'Ganzkörper', LIFT.full[Math.min(3, n)]))
    if (n >= 2) out.push(week('ul', 'Oberkörper und Unterkörper', LIFT.ul[Math.min(4, n)]))
    if (n >= 3 && s.experience !== 'Einsteiger') out.push(week('ppl', 'Push, Pull, Legs', LIFT.ppl[n === 4 ? 3 : n]))
  } else if (end) out.push(week('endu', 'Ausdauer', cardio(n, s)))
  // Reihenfolge nach Ziel, ohne Angabe bleibt sie neutral
  const first: Record<string, string[]> = { Muskelaufbau: ['ul', 'ppl'], Maximalkraft: ['ul', 'full'], Ausdauer: ['endu'], 'Körperfett reduzieren': ['full'], 'Gesund bleiben': ['full'], Hybrid: ['hybrid'] }
  const want = first[s.goal] ?? []; const rank = (p: Proposal) => { const i = want.indexOf(p.id); return i < 0 ? 9 : i }
  const l = out.map((p, i) => ({ p, i })).sort((a, b) => rank(a.p) - rank(b.p) || a.i - b.i).map(x => x.p)
  return [...l, { id: 'none', name: 'Selbst zusammenstellen', sub: 'Mit einem leeren Wochenplan starten', days: [] }]
}
/** Übungen, für die ein Gerät fehlt, gegen passende tauschen. Gibt es keine, entfällt die Übung. */
export function fitTemplate(t: Template, ex: Map<string, Exercise>, equipment: string[]): Template | null {
  if (!t.items.some(i => { const e = ex.get(i.exerciseId); return e && !equipment.includes(e.equipment) })) return null
  const used = t.items.map(i => i.exerciseId); const items: Template['items'] = []; const loc = { equipment } as Location
  for (const i of t.items) {
    const e = ex.get(i.exerciseId); if (!e || equipment.includes(e.equipment)) { items.push(i); continue }
    const a = alternatives(e, [...ex.values()], { location: loc, skip: [...used, ...items.map(x => x.exerciseId)] })[0]?.ex
    if (a) items.push({ ...i, id: `${t.id}-${a.id}`, exerciseId: a.id, sets: i.sets.map(x => (a.kind === 'time' && e.kind !== 'time' ? { ...x, repMin: undefined, repMax: undefined, time: x.time ?? 30 } : x)) })
  }
  return { ...t, items }
}
