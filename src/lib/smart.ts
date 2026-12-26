import type { Activity, Exercise, Location, Session, Settings, Template, TemplateItem, WSet } from './types'
import { isWork, platesFor, r5, roundTo, suggestProgression } from './calc'
import { expectedDuration, ghosts } from './stats'
import { deloading } from './deload'
import { dayKey, fromDisp, kg, plural, toDisp, unitFor, w as wt, type Unit } from './format'

export type LoadCtx = { settings: Settings; location?: Location | null }
type ExLike = Pick<Exercise, 'step' | 'equipment' | 'bar'> & { id?: string }
const BAR = ['Langhantel', 'SZ-Stange', 'Multipresse', 'Trap-Bar']
export const usesBar = (eq: string) => BAR.includes(eq)

/* ---------- Einstellbare Gewichte ---------- */
const NICE = [0.25, 0.5, 1, 1.25, 2, 2.5, 5, 10, 15, 20, 25]
/** Schrittweite in der Einheit der Übung: 2,5 kg an einem Pfundgerät heißt dort 5 lb, nicht 5,51 lb */
function nice(v: number, u: Unit): number {
  const d = toDisp(v, u); if (Math.abs(d * 4 - Math.round(d * 4)) < 0.02) return fromDisp(Math.round(d * 4) / 4, u)
  return fromDisp(NICE.reduce((b, x) => (Math.abs(x - d) < Math.abs(b - d) ? x : b)), u)
}
/** Gewichtsschritt: Übung vor Trainingsort vor Voreinstellung */
export const stepFor = (ex: (Pick<Exercise, 'step' | 'equipment'> & { id?: string }) | undefined, c: LoadCtx): number => nice(rawStep(ex, c), unitFor(ex?.id))
function rawStep(ex: Pick<Exercise, 'step' | 'equipment'> | undefined, c: LoadCtx): number {
  if (ex?.step) return ex.step
  const s = c.location?.steps ?? c.settings.steps
  return usesBar(ex?.equipment ?? '') ? s.barbell : ex?.equipment === 'Kurzhantel' || ex?.equipment === 'Kettlebell' ? s.dumbbell : ex?.equipment === 'Maschine' || ex?.equipment === 'Kabelzug' ? s.machine : 2.5
}
export function barOf(ex: ExLike, c: LoadCtx): number {
  if (ex.bar != null) return ex.bar
  const b = ex.equipment === 'SZ-Stange' ? 10 : ex.equipment === 'Trap-Bar' ? 25 : c.location?.bar ?? 20
  return unitFor(ex.id) === 'lb' ? fromDisp(Math.round(toDisp(b, 'lb') / 5) * 5, 'lb') : b // 20 kg entsprechen dort der 45-lb-Stange
}
/** Übliche Pfundscheiben, wenn die Übung in Pfund läuft */
const LB = [45, 35, 25, 10, 5, 2.5].map(x => ({ kg: fromDisp(x, 'lb'), n: 8 }))
export const platesAt = (exId: string | undefined, own: { kg: number; n: number }[]) => (unitFor(exId) === 'lb' && !own.some(p => Math.abs(toDisp(p.kg, 'lb') - 45) < 0.01) ? LB : own)
/** Auf ein Gewicht bringen, das sich an diesem Ort tatsächlich auflegen lässt */
export function fitLoad(ex: ExLike, v: number, c: LoadCtx, mode = c.settings.rounding): number {
  const x = roundTo(v, stepFor(ex, c), mode); if (!usesBar(ex.equipment)) return x
  const bar = barOf(ex, c); if (x <= bar) return bar
  const pl = platesAt(ex.id, c.location?.plates ?? []); if (!pl.length) return x
  const r = platesFor(x, bar, pl); if (r.exact) return x
  return mode === 'up' ? r.above ?? r.total : mode === 'down' ? r.below ?? bar : r.total
}

/* ---------- Smart Progression ---------- */
export interface Tip { weight: number; delta: number; kind: 'up' | 'down'; why: string; last: string }
const DAY = 864e5
/** Vorschlag aus der Historie. Er wird nur angezeigt, nie von selbst eingetragen. */
export function smartTip(ex: Exercise | undefined, sessions: Session[], c: LoadCtx, plan?: Pick<WSet, 'type' | 'repMin' | 'repMax'>[], now = Date.now()): Tip | null {
  if (!c.settings.overload || !ex || (ex.kind !== 'weight' && ex.kind !== 'bwplus') || (ex.prog && !ex.prog.enabled)) return null
  // Maschinen sind von Studio zu Studio verschieden übersetzt, verglichen wird dort nur am selben Ort
  const own = ex.equipment === 'Maschine' || ex.equipment === 'Kabelzug'; const at = c.location?.id
  const gs = ghosts(sessions, ex.id, now + 1).filter(g => !own || !at || !g.session.locationId || g.session.locationId === at)
  const light = deloading(c.settings, dayKey(new Date(now)))
  // Nach einer leichten Woche dort weitermachen, wo es davor war
  const g = (light ? gs : gs.filter(x => !x.session.deload && !x.session.adapt?.ease))[0] ?? gs[0]; if (!g || now - g.session.startedAt > 42 * DAY) return null
  const work = (x: typeof g) => x.ex.sets.filter(s => s.type === 'A' && s.done && s.weight != null && s.reps != null)
  const w = work(g); if (!w.length) return null
  const ranged = (plan?.filter(s => s.type === 'A' && s.repMax) ?? []); const old = g.ex.sets.filter(s => s.type === 'A' && s.repMax)
  const src = ranged[0] ?? old[0]; const repMax = ex.prog?.repMax ?? src?.repMax; const repMin = ex.prog?.repMin ?? src?.repMin ?? repMax; if (!repMax || !repMin) return null
  const need = ex.prog?.sets ?? Math.max(1, ranged.length || old.length); const base = w[0].weight!; const step = ex.prog?.step || stepFor(ex, c)
  const u = unitFor(ex.id); const last = w.map(s => `${wt(s.weight, u)} × ${s.reps}`).join(', ')
  if (light) { const top = (gs.find(x => !x.session.deload) ?? g).ex.sets.filter(s => s.type === 'A' && s.done && s.weight != null); const b0 = top.length ? Math.max(...top.map(s => s.weight!)) : base; const weight = fitLoad(ex, b0 * 0.85, c, 'down'); return ex.kind === 'weight' && weight > 0 && weight < b0 - 0.01 ? { weight, delta: r5(weight - b0), kind: 'down', last, why: `Leichte Woche: rund 15 Prozent unter deinen ${kg(b0, u)}. Hör auf, solange es sich noch leicht anfühlt.` } : null }
  if (w.some(s => Math.abs(s.weight! - base) > 0.01)) return null
  const full = suggestProgression(w, { enabled: true, repMin, repMax, sets: need, step: 0 }) != null
  if (full) {
    if (c.settings.rir && w.some(s => s.rir === 0)) return null
    const weight = ex.kind === 'bwplus' ? r5(base + step) : fitLoad(ex, base + step, c, 'up'); const delta = r5(weight - base); if (delta <= 0.01) return null
    // Große Sprünge bei kleinen Gewichten erst nach zwei zusätzlichen Wiederholungen
    if (ex.kind === 'weight' && delta / Math.max(base, 1) > 0.12 && !w.every(s => s.reps! >= repMax + 2)) return null
    return { weight, delta, kind: 'up', last, why: `Letztes Mal hast du ${need === 1 ? 'den Arbeitssatz' : `alle ${w.length} Arbeitssätze`} mit mindestens ${repMax} Wiederholungen geschafft. ${kg(weight, u)} ist das nächste Gewicht, das sich einstellen lässt. ${repMin < repMax ? `Schaffst du damit vorerst nur ${repMin}, ist das genau richtig.` : ''}`.trim() }
  }
  const p = gs[gs.indexOf(g) + 1]; const v = p && work(p); const miss = (l: WSet[]) => l.reduce((n, s) => n + s.reps!, 0) / l.length < repMin
  if (v?.length && v.every(s => Math.abs(s.weight! - base) < 0.01) && miss(w) && miss(v) && ex.kind === 'weight') {
    const weight = fitLoad(ex, base * 0.93, c, 'down'); if (weight < base - 0.01 && weight > 0) return { weight, delta: r5(weight - base), kind: 'down', last, why: `In den letzten zwei Trainings lagst du mit ${kg(base, u)} unter ${plural(repMin, 'Wiederholung', 'Wiederholungen')}. Mit etwas weniger Gewicht kommst du wieder in deinen Bereich und kannst von dort steigern.` }
  }
  return null
}

/* ---------- Übung ersetzen ---------- */
/** Bewegungsmuster, grob aus Name und Hauptmuskel abgeleitet */
export function pattern(e: Pick<Exercise, 'de' | 'en' | 'primary'>): string {
  const n = `${e.de} ${e.en}`.toLowerCase(); const m = e.primary
  if (m === 'Brust') return /flieg|fly|butterfly|cross|pec deck|pullover/.test(n) ? 'fly' : /dip/.test(n) ? 'dip' : 'push'
  if (m === 'Schultern') return /seit|lateral|front ?heb|front raise|reverse|rear|face|pull-apart|rotation|y-raise/.test(n) ? (/reverse|rear|face|pull-apart/.test(n) ? 'rear' : 'raise') : 'press'
  if (m === 'Latissimus' || m === 'Oberer Rücken') return /ruder|row/.test(n) ? 'row' : /klimm|lat|pull-?up|chin|pulldown/.test(n) && !/überz|pullover|straight/.test(n) ? 'pulldown' : /überz|pullover|straight/.test(n) ? 'pullover' : /reverse|rear|face/.test(n) ? 'rear' : /shrug|heben|clean|snatch|umsetz|reiß/.test(n) ? 'lift' : 'row'
  if (m === 'Quadrizeps') return /streck|extension/.test(n) ? 'knee' : /ausfall|lunge|bulgar|step|split|pistol/.test(n) ? 'lunge' : 'squat'
  if (m === 'Beinbeuger' || m === 'Unterer Rücken' || m === 'Gesäß') return /beug|curl/.test(n) && !/rumpf|good/.test(n) ? 'curl' : /abdu|kick|abspreiz/.test(n) ? 'abduct' : /thrust|brücke|bridge/.test(n) ? 'thrust' : 'hinge'
  if (m === 'Trizeps') return /dip|bank|press|drücken am|enge/.test(n) && !/pushdown|kabel/.test(n) ? 'push' : /überkopf|overhead|french|skull|stirn/.test(n) ? 'overhead' : 'extend'
  return m
}
const share = (a: string[], b: string[]) => (a.length || b.length ? a.filter(x => b.includes(x)).length / Math.max(1, Math.max(a.length, b.length)) : 1)
/** Bis zu drei passende Alternativen, wenn ein Gerät besetzt ist */
export function alternatives(ex: Exercise, list: Exercise[], o: { location?: Location | null; used?: Map<string, number>; skip?: string[] } = {}): { ex: Exercise; why: string }[] {
  const p = pattern(ex)
  return list.filter(x => x.id !== ex.id && !x.archived && x.primary === ex.primary && !o.skip?.includes(x.id) && (!o.location || o.location.equipment.includes(x.equipment)))
    .map(x => {
      const same = pattern(x) === p; const other = x.equipment !== ex.equipment; const used = o.used?.get(x.id) ?? 0
      const light = ex.kind === 'weight' && x.kind !== 'weight' ? -1.5 : 0
      return { ex: x, s: (same ? 4 : 0) + share(x.secondary, ex.secondary) * 2 + (other ? 1 : 0) + Math.min(1.5, used * 0.3) + (x.fav ? 0.8 : 0) + light + (x.unilateral === ex.unilateral ? 0.4 : 0), why: [same ? 'Gleiche Bewegung' : `Trainiert ebenfalls ${ex.primary}`, x.equipment].join(', ') }
    }).sort((a, b) => b.s - a.s || a.ex.de.localeCompare(b.ex.de, 'de')).slice(0, 3).map(({ ex: e, why }) => ({ ex: e, why }))
}

/* ---------- Trainingsdauer anpassen ---------- */
export interface Short { items: TemplateItem[]; sec: number; dropped: string[]; trimmed: { name: string; from: number; to: number }[] }
const WORK = 40; const SETUP = 75
function itemSec(i: TemplateItem, ex: Exercise | undefined, st: Settings): number {
  const warm = ex?.warmup?.enabled && !i.sets.some(s => s.type === 'W') && ex.kind === 'weight' ? ex.warmup.steps.reduce((n, s) => n + WORK + s.rest, 0) : 0
  return SETUP + warm + i.sets.reduce((n, s) => n + WORK + (s.rest ?? i.rest ?? ex?.rest ?? st.rest[s.type]), 0)
}
/** Kürzere Variante für heute. Schwere Grundübungen bleiben, Zusatzübungen verlieren zuerst Sätze, dann fallen sie weg. Die Pausen bleiben, wie sie sind. */
export function shorten(t: Template, minutes: number, d: { exercises: Map<string, Exercise>; sessions: Session[]; activities: Activity[]; settings: Settings }): Short {
  const cost = (l: TemplateItem[]) => l.reduce((n, i) => n + itemSec(i, d.exercises.get(i.exerciseId), d.settings), 0)
  const raw = cost(t.items); const real = expectedDuration(t, d.sessions, d.activities, d.settings)
  // Eigenes Tempo aus vergangenen Trainings einrechnen
  const pace = real.measured && raw ? Math.min(1.35, Math.max(0.75, real.sec / raw)) : 1; const goal = minutes * 60
  let l = structuredClone(t.items); const sec = () => cost(l) * pace; const name = (i: TemplateItem) => d.exercises.get(i.exerciseId)?.de ?? 'Übung'
  const seen = new Set<string>(); const rank = new Map(t.items.map((i, k) => { const e = d.exercises.get(i.exerciseId); const first = !!e && !seen.has(e.primary); if (e) seen.add(e.primary); return [i.id, (e?.secondary.length ?? 0) * 2 + (first ? 2 : 0) + (1 - k / t.items.length) * 3 + (k === 0 ? 4 : 0)] as const }))
  const low = () => [...l].sort((a, b) => rank.get(a.id)! - rank.get(b.id)!)
  const wk = (i: TemplateItem) => i.sets.filter(isWork).length
  const cut = (i: TemplateItem) => { const k = i.sets.map(isWork).lastIndexOf(true); if (k >= 0) i.sets.splice(k, 1) }
  while (sec() > goal * 1.04) {
    const o = low(); const a = o.slice(0, Math.max(1, Math.ceil(o.length * 0.6))).find(i => wk(i) > 2)
    const covered = o.find(i => { const e = d.exercises.get(i.exerciseId); return l.length > 2 && l.some(j => j !== i && (d.exercises.get(j.exerciseId)?.primary === e?.primary || !!e && d.exercises.get(j.exerciseId)?.secondary.includes(e.primary))) })
    if (a) cut(a); else if (covered) l = l.filter(i => i !== covered); else if (l.length > 1) l = l.filter(i => i !== o[0]); else if (wk(l[0]) > 2) cut(l[0]); else break
  }
  return { items: l, sec: sec(), dropped: t.items.filter(i => !l.some(j => j.id === i.id)).map(name), trimmed: t.items.flatMap(i => { const j = l.find(x => x.id === i.id); return j && wk(j) < wk(i) ? [{ name: name(i), from: wk(i), to: wk(j) }] : [] }) }
}
