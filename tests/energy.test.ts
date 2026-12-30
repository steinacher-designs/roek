import { beforeEach, describe, expect, it } from 'vitest'
import { activityBurn, ageOf, basal, burnIndex, burnSeries, dayBurn, effort, lacks, strengthBurn, unique, type Person } from '../src/lib/energy'
import { choose, correct, dropSource, mergeEntry, putBody } from '../src/lib/sources'
import { db } from '../src/lib/db'
import { addDays, dayKey } from '../src/lib/format'
import type { Activity, BodyEntry, Session } from '../src/lib/types'

const P: Person = { kg: 70, cm: 170, age: 30, sex: 'f', pal: 1.4, maxHr: 187, rhr: 55 }
const T = new Date('2026-11-10T17:00:00').getTime()
const ses = (n: number, min: number, p: Partial<Session> = {}, gap = min / n) => ({ id: 's', status: 'done', sport: 'strength', startedAt: T, pausedMs: 0, duration: min * 60, bodyWeight: 70, exercises: [{ sets: Array.from({ length: n }, (_, i) => ({ type: 'A', done: true, reps: 10, doneAt: T + (i + 1) * gap * 6e4 })) }], ...p }) as unknown as Session
const act = (p: Partial<Activity>) => ({ id: 'a', sport: 'run', name: 'Lauf', startedAt: T, day: '2026-11-10', duration: 3600, source: 'file', ...p }) as Activity

describe('Grundumsatz', () => {
  it('Mifflin-St Jeor, nachgerechnet', () => { expect(basal(P)).toBe(1452); expect(basal({ ...P, sex: 'm' })).toBe(1618); expect(basal({ ...P, sex: null })).toBe(1535) })
  it('ohne Angaben gibt es keinen Wert statt einer Null', () => { const q = { ...P, age: null, cm: null }; expect(basal(q)).toBeNull(); expect(lacks(q)).toEqual(['Körpergröße', 'Geburtsjahr']); expect(ageOf(2024, 2026)).toBeNull(); expect(ageOf(1996, 2026)).toBe(30) })
})
describe('Krafttraining', () => {
  it('bleibt in der belegten Spanne von 3,5 bis 6 MET', () => { for (const [n, m] of [[3, 60], [12, 60], [24, 60], [40, 60], [60, 30]]) { const e = effort(ses(n, m)); expect(e.met).toBeGreaterThanOrEqual(3.5); expect(e.met).toBeLessThanOrEqual(6) } expect(strengthBurn(ses(20, 60), P)).toEqual({ kcal: 253, src: 'est' }) })
  it('mehr Sätze in derselben Zeit verbrauchen mehr, die Live-Anzeige sinkt nie', () => { expect(strengthBurn(ses(24, 60), P)!.kcal).toBeGreaterThan(strengthBurn(ses(12, 60), P)!.kcal); const s = ses(3, 9, { status: 'active', duration: 0, pausedAt: null }); let last = 0; for (let m = 2; m < 14; m++) { const v = strengthBurn(s, P, T + m * 6e4)!.kcal; expect(v).toBeGreaterThanOrEqual(last); last = v } })
  it('vergessene Uhr und lange Unterbrechungen zählen nicht', () => { const a = strengthBurn(ses(20, 60), P)!.kcal; const b = strengthBurn(ses(20, 300, {}, 3), P)!.kcal; expect(b).toBeLessThan(a * 1.35); const p = ses(20, 60, { pausedMs: 30 * 6e4 }); expect(strengthBurn(p, P)!.kcal).toBe(a) })
  it('Puls verschiebt nur innerhalb der Spanne, Uhr und eigene Eingabe gehen vor', () => { const lo = strengthBurn(ses(20, 60, { watch: { source: 'band', avgHr: 85 } } as never), P)!; const hi = strengthBurn(ses(20, 60, { watch: { source: 'band', avgHr: 150 } } as never), P)!; expect(lo.src).toBe('hr'); expect(hi.kcal).toBeGreaterThan(lo.kcal); expect(hi.kcal).toBeLessThanOrEqual(350); expect(strengthBurn(ses(20, 60, { watch: { source: 'garmin', avgHr: 150, kcal: 333 } } as never), P)).toEqual({ kcal: 333, src: 'watch' }); expect(strengthBurn(ses(20, 60, { energy: { kcal: 200, src: 'own' } }), P)!.kcal).toBe(200) })
  it('ohne Gewicht kein Wert', () => expect(strengthBurn(ses(20, 60, { bodyWeight: null }), { ...P, kg: null })).toBeNull())
})
describe('Ausdauer', () => {
  it('Laufen rund eine Kilokalorie je Kilo und Kilometer, Gehen die Hälfte', () => { expect(activityBurn(act({ distance: 10000 }), P)!.kcal).toBe(700); expect(activityBurn(act({ sport: 'other', kind: 'Walking', distance: 5000 }), P)!.kcal).toBe(175) })
  it('Garmin enthält den Ruheverbrauch, Apple nicht', () => { expect(activityBurn(act({ kcal: 700, source: 'garmin' }), P)!.kcal).toBe(630); expect(activityBurn(act({ kcal: 700, source: 'apple' }), P)!.kcal).toBe(700); expect(activityBurn(act({ kcal: 500, source: 'manual' }), P)).toEqual({ kcal: 500, src: 'own' }) })
  it('dieselbe Einheit aus zwei Quellen zählt einmal, Garmin vor Strava', () => { const l = unique([], [act({ id: '1', source: 'strava' }), act({ id: '2', source: 'garmin', startedAt: T + 30e3 })]); expect(l.map(x => x.id)).toEqual(['2']); expect(unique([ses(20, 60)], [act({ id: '1', source: 'garmin' })])).toEqual([]) })
})
describe('Tag', () => {
  const day = dayKey(T); const now = T + 5 * 864e5; const steps = (v: number, p: Partial<BodyEntry> = {}) => ({ id: `steps:${day}`, key: 'steps', date: day, value: v, ...p }) as BodyEntry
  it('trennt Kraft, Ausdauer und Alltag und rechnet Schritte aus Läufen heraus', () => {
    const base = { sessions: [ses(20, 60)], activities: [] as Activity[], body: [steps(8000)] }; const a = dayBurn(day, burnIndex(base), P, now); expect(a).toMatchObject({ strength: 253, endurance: 0, daily: 197, dailySrc: 'steps', rest: 1452 }); expect(a.active).toBe(450); expect(a.total).toBe(Math.round(1452 * 1.2) + 450)
    const run = act({ distance: 6000, duration: 2100, startedAt: T - 8 * 36e5 }); const b = dayBurn(day, burnIndex({ ...base, activities: [run], body: [steps(14000)] }), P, now); expect(b.endurance).toBe(420); expect(b.daily).toBeLessThan(215)
  })
  it('ohne Schritte zählt die Angabe zum Alltag, ohne Profil bleibt der Teil leer', () => { const ix = burnIndex({ sessions: [], activities: [], body: [] }); expect(dayBurn(day, ix, P, now)).toMatchObject({ daily: 290, dailySrc: 'pal', steps: null }); expect(dayBurn(day, ix, { ...P, age: null }, now)).toMatchObject({ daily: null, dailySrc: null, rest: null, total: null }) })
  it('gemessene Tageswerte werden nicht zu Trainings addiert', () => { const ix = burnIndex({ sessions: [ses(20, 60)], activities: [], body: [{ id: `kcal:${day}`, key: 'kcal', date: day, value: 600, src: 'apple' } as BodyEntry] }); expect(dayBurn(day, ix, P, now)).toMatchObject({ active: 600, daily: 347, dailySrc: 'device' }) })
  it('der laufende Tag zählt nur bis jetzt und nicht im Durchschnitt', () => { const n = new Date('2026-11-10T12:00:00').getTime(); const ix = burnIndex({ sessions: [], activities: [], body: [] }); expect(dayBurn(day, ix, P, n).rest).toBe(726); const s = burnSeries([{ from: addDays(day, -3), to: day, k: '', label: '' }], ix, P, day)[0]; expect(s.days).toBe(3); expect(s.total).toBe(Math.round(1452 * 1.2) + 290) })
})
describe('Quellen', () => {
  beforeEach(async () => { await db.body.clear() })
  it('Reihenfolge und Ausreißer', () => { expect(choose('sleep', { band: 6, garmin: 7, apple: 8 })).toEqual({ src: 'garmin', value: 7 }); expect(choose('steps', { band: 9000, garmin: 900 })!.src).toBe('band'); expect(choose('steps', { band: 9000, garmin: 7000 })!.src).toBe('garmin'); expect(choose('sleep', { own: 5, garmin: 7 })!.src).toBe('own'); expect(choose('sleep', {})).toBeNull() })
  it('jeder Tag bleibt ein Eintrag, Korrektur lässt sich zurücknehmen, eine Quelle allein entfernen', async () => {
    const v = (value: number) => [{ key: 'sleep', date: '2026-11-10', value }]; await putBody(v(6.5), 'band'); await putBody(v(7), 'garmin'); expect(await db.body.count()).toBe(1); expect(await db.body.get('sleep:2026-11-10')).toMatchObject({ value: 7, src: 'garmin', all: { band: 6.5, garmin: 7 } }); expect(await putBody(v(7), 'garmin')).toBe(0)
    await correct('sleep', '2026-11-10', 8); await putBody(v(7.2), 'garmin'); expect(await db.body.get('sleep:2026-11-10')).toMatchObject({ value: 8, src: 'own' }); await correct('sleep', '2026-11-10', null); expect(await db.body.get('sleep:2026-11-10')).toMatchObject({ value: 7.2, src: 'garmin' }); await dropSource('garmin'); expect(await db.body.get('sleep:2026-11-10')).toMatchObject({ value: 6.5, src: 'band', all: undefined }); await dropSource('band'); expect(await db.body.count()).toBe(0)
  })
  it('ältere Einträge ohne Liste bleiben gültig', () => expect(mergeEntry({ id: 'steps:x', key: 'steps', date: 'x', value: 5000, src: 'garmin' } as BodyEntry, { key: 'steps', date: 'x', value: 4000 }, 'apple')).toMatchObject({ value: 5000, src: 'garmin', all: { garmin: 5000, apple: 4000 } }))
})
