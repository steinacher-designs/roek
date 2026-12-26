import { describe, expect, it } from 'vitest'
import type { Activity, AdaptCfg, BodyEntry, PlanEntry, Session, Settings, Template } from '../src/lib/types'
import { cardio, DEFAULT_ADAPT, explainReady, index, learn, lightWeek, muscles, propose, readiness, tweak, type Ctx, type Input } from '../src/lib/adapt'
import { fromMask, toMask } from '../src/lib/recovery'
import { smartTip } from '../src/lib/smart'
import { LIBRARY } from '../src/data/exercises'
import { DEFAULT_SETTINGS, TEMPLATES } from '../src/data/templates'
import { addDays, dayKey, fromKey } from '../src/lib/format'

const T = dayKey(); const cfg: AdaptCfg = { ...DEFAULT_ADAPT, at: 1 }; const EX = new Map(LIBRARY.map(e => [e.id, e])); const at = (d: string, h = 17) => fromKey(d).getTime() + h * 36e5
const body = (key: string, back: number, value: number, src?: string): BodyEntry => { const date = addDays(T, -back); return { id: `${key}:${date}`, key, date, value, src } }
/** Verlauf mit natürlicher Schwankung */
const run = (key: string, base: number, wob: number, n = 40, from = 1) => Array.from({ length: n }, (_, i) => body(key, i + from, Math.round((base + wob * Math.sin(i * 1.7)) * 10) / 10, 'garmin'))
const lift = (back: number, ids: string[], sets = 3, w = 80, o: Partial<Session> = {}): Session => ({ id: `s${back}${ids[0]}`, status: 'done', sport: 'strength', name: 'T', color: '#fff', startedAt: at(addDays(T, -back)), endedAt: at(addDays(T, -back), 18), pausedMs: 0, duration: 3600, source: 'app', exercises: ids.map(id => { const e = EX.get(id)!; return { id: `${back}${id}`, exerciseId: id, name: e.de, kind: e.kind, unilateral: e.unilateral, primary: e.primary, secondary: e.secondary, equipment: e.equipment, sets: Array.from({ length: sets }, (_, i) => ({ id: `${i}`, type: 'A' as const, weight: w, reps: 8, done: true, repMin: 6, repMax: 8 })) } }), ...o })
const act = (back: number, sport: 'run' | 'ride', min: number, o: Partial<Activity> = {}): Activity => ({ id: `a${back}${sport}`, sport, name: sport, startedAt: at(addDays(T, -back)), day: addDays(T, -back), duration: min * 60, source: 'garmin', ...o })
const weeks = (skip = 0) => Array.from({ length: 40 }, (_, i) => i + 1).filter(i => i > skip && i % 3 === 0).map(i => lift(i, ['bankdruecken', 'rudern-lh']))
const input = (o: Partial<Input> = {}): Input => ({ sessions: weeks(), activities: [], body: [], maxHr: 190, ...o })
const R = (o: Partial<Input>, c: Partial<AdaptCfg> = {}) => readiness(index(input(o), { ...cfg, ...c }), T, { ...cfg, ...c })
const push = TEMPLATES.find(t => t.id === 'tpl-push')!; const S: Settings = { ...DEFAULT_SETTINGS, goal: 'Muskelaufbau' }
const ctx = (o: Partial<Ctx> = {}): Ctx => ({ settings: S, location: null, exercises: EX, sessions: weeks(), activities: [], templates: TEMPLATES, plan: [], breaks: [], ...o })
const entry = (id: string, back: number, tpl: Template | null, o: Partial<PlanEntry> = {}): PlanEntry => ({ id, date: addDays(T, -back), order: 0, templateId: tpl?.id, name: tpl?.name ?? 'x', color: '#fff', sport: tpl?.sport ?? 'strength', ...o })
const night = (s: number, h: number, r: number) => [...run('sleep', 7.4, 0.5), ...run('hrv', 62, 5), ...run('rhr', 50, 1.5), body('sleep', 0, s, 'garmin'), body('hrv', 0, h, 'garmin'), body('rhr', 0, r, 'garmin')]

describe('Bereitschaft', () => {
  it('ohne genug Daten keine Zahl, sondern was fehlt', () => {
    const a = R({ sessions: [], body: [] }); expect(a.score).toBeNull(); expect(a.quality).toBe(0); expect(explainReady(a)).toContain('fehlt')
    expect(R({ sessions: [], body: [body('sleep', 0, 5)] }).score).toBeNull() // ein einzelner Wert ohne Vergleich
    expect(R({ body: [] }).score).toBeNull() // nur Trainings, nichts von heute
  })
  it('vergleicht mit den eigenen Werten, nicht mit einem Normwert', () => {
    const short = [...run('sleep', 5.8, 0.4), body('sleep', 0, 5.9)]; const long = [...run('sleep', 8.4, 0.4), body('sleep', 0, 5.9)]
    expect(R({ body: short }).score!).toBeGreaterThan(R({ body: long }).score! + 10)
  })
  it('gewöhnlicher Tag liegt um 70, guter darüber, schlechter deutlich darunter', () => {
    const n = R({ body: night(7.4, 62, 50) }); const g = R({ body: night(8.4, 74, 47) }); const b = R({ body: night(4.8, 45, 57) })
    expect(n.score).toBeGreaterThanOrEqual(64); expect(n.score).toBeLessThanOrEqual(80); expect(g.score!).toBeGreaterThan(n.score!); expect(b.score!).toBeLessThan(45); expect(b.zone).toBe('tired'); expect(n.quality).toBeGreaterThanOrEqual(2); expect(explainReady(b)).toMatch(/Schlaf|HRV|Ruhepuls/)
  })
  it('funktioniert ohne Uhr nur mit Trainings und Check-in', () => {
    const l = R({ body: [body('c:feel', 0, 1), body('c:energy', 0, 1), body('c:sq', 0, 1)] }); const h = R({ body: [body('c:feel', 0, 3), body('c:energy', 0, 3), body('c:sq', 0, 3)] }); expect(l.score).not.toBeNull(); expect(l.score!).toBeLessThan(50); expect(h.score!).toBeGreaterThan(75)
  })
  it('widersprüchliche Werte: gedämpft, geringere Datenqualität, klarer Hinweis', () => {
    const x = R({ body: [...night(8.6, 44, 50), body('c:feel', 0, 3)] }); expect(x.mixed).toBe(true); expect(x.score!).toBeGreaterThan(45); expect(x.score!).toBeLessThan(85); expect(x.quality).toBeLessThan(3); expect(explainReady(x)).toContain('widersprechen')
  })
  it('unplausible Messwerte werden ignoriert, nicht verrechnet', () => {
    const x = R({ body: [...run('rhr', 50, 1.5), body('rhr', 0, 104, 'garmin'), ...run('sleep', 7.4, 0.5), body('sleep', 0, 7.4), body('hrv', 0, 900)] }); expect(x.ignored.join()).toContain('Ruhepuls'); expect(x.factors.some(f => f.id === 'rhr' || f.id === 'hrv')).toBe(false); expect(x.score!).toBeGreaterThan(60)
  })
  it('viel Belastung in den letzten Tagen senkt den Wert', () => {
    const b = [body('c:feel', 0, 2)]; const heavy = R({ body: b, sessions: [...weeks(3), lift(1, ['kniebeugen', 'rdl', 'beinpresse', 'beinbeuger'], 5), lift(2, ['bankdruecken', 'rudern-lh', 'klimmzuege'], 6)], activities: [act(1, 'run', 90)] }); expect(heavy.score!).toBeLessThan(R({ body: b, sessions: weeks(4) }).score! - 8)
  })
  it('abgeschaltete Quellen zählen nicht', () => {
    const b = night(4.5, 45, 57); expect(R({ body: b }, { sleep: false }).factors.some(f => f.id === 'sleep')).toBe(false); expect(R({ body: b }, { recovery: false }).factors.some(f => f.id === 'hrv')).toBe(false); expect(R({ body: b }, { garmin: false }).score).toBeNull()
  })
  it('Strava zählt nur mit Freigabe und eigener Zustimmung', () => {
    const i = input({ activities: [act(1, 'run', 60, { source: 'strava' })] }); expect(index(i, cfg).load.has(addDays(T, -1))).toBe(false); expect(index(i, { ...cfg, strava: true }).load.has(addDays(T, -1))).toBe(false); expect(index(i, { ...cfg, strava: true }, true).load.has(addDays(T, -1))).toBe(true)
  })
  it('ein ungeklärtes Doppel zählt nicht zweimal', () => expect(index(input({ activities: [act(1, 'run', 60), act(1, 'run', 60, { id: 'b', maybe: 'a1run' })] }), cfg).load.get(addDays(T, -1))!.endurance).toBeCloseTo(9, 0))
})
describe('Muskeln', () => {
  it('langer Lauf, Radtour und Oberkörper belasten Verschiedenes', () => {
    const m = (i: Partial<Input>) => new Map(muscles(index(input({ sessions: [], ...i }), cfg), T, null, at(T, 8)).map(r => [r.muscle, r])); const a = m({ activities: [act(1, 'run', 110, { avgHr: 150 })] }); const b = m({ activities: [act(1, 'ride', 110, { avgHr: 150 })] }); const c = m({ sessions: [lift(1, ['bankdruecken', 'schulterdruecken-kh'], 6)] })
    expect(a.get('Waden')!.load).toBeGreaterThan(b.get('Waden')!.load * 2); expect(b.get('Quadrizeps')!.load).toBeGreaterThan(b.get('Waden')!.load); expect(c.get('Brust')!.state).toBe('tired'); expect(c.has('Quadrizeps')).toBe(false); expect(a.has('Brust')).toBe(false)
  })
  it('Muskelkater wirkt dort, wo er sitzt', () => {
    expect(fromMask(toMask(['Brust', 'Nacken']))).toEqual(['Brust', 'Nacken']); const m = new Map(muscles(index(input({ sessions: [], body: [body('c:sore', 0, 3), body('c:areas', 0, toMask(['Waden']))] }), cfg), T).map(r => [r.muscle, r.state])); expect(m.get('Waden')).toBe('tired'); expect(m.size).toBe(1)
  })
  it('Intensität der Ausdauer aus Zonen oder Puls', () => { expect(cardio(act(1, 'run', 60, { hrZones: [0, 0, 0, 1800, 1800] }))).toBeGreaterThan(cardio(act(1, 'run', 60, { hrZones: [3600, 0, 0, 0, 0] })) * 1.8); expect(cardio(act(1, 'run', 60, { avgHr: 170 }), 190)).toBeGreaterThan(cardio(act(1, 'run', 60, { avgHr: 120 }), 190)) })
})
describe('Vorschläge', () => {
  const go = (b: BodyEntry[], o: { c?: Partial<Ctx>; i?: Partial<Input>; e?: PlanEntry | null; t?: Template | null } = {}) => { const i = index(input({ body: b, ...o.i }), cfg); const r = readiness(i, T, cfg); return propose(i, r, muscles(i, T, null, at(T, 16)), ctx({ ...(o.i?.sessions ? { sessions: o.i.sessions } : {}), ...o.c }), { template: o.t === undefined ? push : o.t, entry: o.e }) }
  const fresh = weeks(4)
  it('hoher Wert ändert nichts und erhöht nie Gewichte', () => { const p = go(night(8.6, 76, 46), { i: { sessions: fresh } }); expect(p.kind).toBe('keep'); expect(p.changes).toEqual([]); expect(p.why.join()).toContain('kein Grund für mehr Gewicht') })
  it('niedriger Wert: weniger Gewicht, weniger Sätze, längere Pause, Vorlage bleibt gleich', () => {
    const before = JSON.stringify(push); const p = go(night(5.6, 50, 54), { i: { sessions: fresh } }); const q = p.kind === 'ease' ? p : p.alt!; expect(q.kind).toBe('ease'); const b = q.items!.find(i => i.exerciseId === 'bankdruecken')!; expect(b.sets.length).toBeLessThan(push.items[0].sets.length); expect(q.changes[0].from).toMatch(/80/); expect(q.why.length).toBeGreaterThan(0); expect(q.used).toContain('HRV'); expect(JSON.stringify(push)).toBe(before)
    for (const i of q.items!) for (const s of i.sets) if (s.weight) expect(s.weight).toBeLessThan(80)
  })
  it('sehr niedriger Wert mit Plan: Ruhetag am nächsten freien Tag', () => { const p = go(night(3.8, 38, 60), { i: { sessions: fresh }, e: entry('p1', 0, push), c: { plan: [entry('p1', 0, push), entry('p2', -1, TEMPLATES[1])] } }); expect(p.kind).toBe('move'); expect(p.move).toEqual({ id: 'p1', to: addDays(T, 2) }); expect(p.alt?.kind).toBe('ease') })
  it('beanspruchte Brust, frische Beine morgen: Tage tauschen', () => {
    const legs = TEMPLATES.find(t => t.id === 'tpl-legs')!; const plan = [entry('p1', 0, push), entry('p2', -1, legs)]; const p = go([body('c:feel', 0, 2)], { i: { sessions: Array.from({ length: 21 }, (_, i) => lift(i * 2 + 1, ['bankdruecken', 'kh-schraegbank', 'schulterdruecken-kh', 'trizeps-seil', 'seitheben'], 5)) }, e: plan[0], c: { plan } }); expect(p.kind).toBe('swap'); expect(p.swap).toEqual({ a: 'p1', b: 'p2' })
  })
  it('Schmerzen: Übung fällt weg, Hinweis, keine Steigerung', () => { const p = go([body('c:feel', 0, 3), body('c:energy', 0, 3), body('c:pain', 0, 1), body('c:hurt', 0, toMask(['Schultern']))], { i: { sessions: fresh } }); expect(p.note).toContain('ärztlich'); expect(p.kind).toBe('ease'); expect(p.items!.every(i => EX.get(i.exerciseId)!.primary !== 'Schultern')).toBe(true); expect(p.changes.some(c => c.to === 'Heute auslassen')).toBe(true) })
  it('Intervalle werden bei müden Tagen zu lockerem Laufen', () => { const t = TEMPLATES.find(x => x.endurance?.intervals)!; const p = go(night(5.2, 48, 55), { i: { sessions: fresh }, t }); const q = p.endurance ? p : p.alt!; expect(q.endurance!.intervals).toBeNull(); expect(q.endurance!.intensity).toBe('Locker'); expect(t.endurance!.intervals).toBeTruthy() })
  it('Kraftziel: Gewicht sinkt weniger als bei Muskelaufbau', () => { const b = night(5.6, 50, 54); const w = (goal: string) => { const p = go(b, { i: { sessions: fresh }, c: { settings: { ...S, goal } } }); return Math.max(...(p.items ?? p.alt!.items!)[0].sets.map(s => s.weight ?? 0)) }; expect(w('Kraft')).toBeGreaterThan(w('Muskelaufbau')) })
  it('leichte Woche wird nicht noch einmal gekürzt', () => expect(go(night(4, 40, 58), { c: { settings: { ...S, deload: { from: addDays(T, -1), to: addDays(T, 5) } } } }).kind).toBe('keep'))
  it('selbst anpassen: Übung tauschen, Sätze, Pause', () => { const y = tweak(push.items[0], { swap: 'brustpresse', sets: 1, rest: 30 }, ctx()); expect(y.item!.exerciseId).toBe('brustpresse'); expect(y.change!.to).toContain('2 Sätze'); expect(y.item!.rest).toBe(210); expect(tweak(push.items[0], { drop: true }, ctx()).item).toBeNull() })
  it('eine entlastete Einheit ist kein Ausgangspunkt für die Progression', () => { const l = [lift(8, ['bankdruecken'], 3, 80), lift(3, ['bankdruecken'], 3, 72.5, { adapt: { id: 'x', score: 40, ease: true } })]; expect(smartTip(EX.get('bankdruecken'), l, { settings: S })!.weight).toBe(82.5) })
  it('leichte Woche nach vielen niedrigen Tagen', () => { const b = [...run('sleep', 7.4, 0.4, 45, 8), ...run('hrv', 62, 4, 45, 8), ...Array.from({ length: 8 }, (_, i) => [body('sleep', i, 4.6), body('hrv', i, 42)]).flat()]; const l = [...weeks(6), lift(1, ['bankdruecken']), lift(3, ['bankdruecken']), lift(5, ['bankdruecken'])]; expect(lightWeek(index(input({ body: b, sessions: l }), cfg), cfg, ctx({ sessions: l }))).toContain('letzten sieben Tage'); expect(lightWeek(index(input({ body: night(7.4, 62, 50), sessions: l }), cfg), cfg, ctx({ sessions: l }))).toBeNull() })
})
describe('Lernen', () => {
  const days = Array.from({ length: 40 }, (_, i) => 120 - i * 3); const bad = (i: number) => i % 3 === 1
  const make = (hit: number) => { const s = days.map((d, i) => lift(d, ['bankdruecken', 'rudern-lh'], 3, 80 * (bad(i) ? 1 - hit : 1))); const b = Array.from({ length: 170 }, (_, i) => { const k = days.indexOf(i); return body('sleep', i, k >= 0 && bad(k) ? 5 : 7.4 + 0.4 * Math.sin(i)) }); return learn(index(input({ sessions: s, body: b }), cfg), cfg) }
  it('erkennt, ob Schlaf bei dieser Person mit der Leistung zusammenhängt', () => { const a = make(0.08); const b = make(0); expect(a.weight.sleep!).toBeGreaterThan(1); expect(b.weight.sleep!).toBeLessThanOrEqual(1.01); expect(a.insights.find(x => x.id === 'sleep')!.text).toContain('unter den übrigen'); expect(b.insights.find(x => x.id === 'sleep')!.text).toContain('etwa gleich') })
  it('verschiebt nur wenig und erst nach genug Trainings', () => { expect(Math.abs(make(0.1).offset)).toBeLessThanOrEqual(5); const few = learn(index(input({ sessions: weeks().slice(0, 4) }), cfg), cfg); expect(few).toMatchObject({ offset: 0, weight: {}, insights: [] }) })
})
