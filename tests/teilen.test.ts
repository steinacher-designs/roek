import { beforeEach, describe, expect, it } from 'vitest'
import { LIBRARY } from '../src/data/exercises'
import { DEFAULT_SETTINGS, TEMPLATES } from '../src/data/templates'
import { db, wipe } from '../src/lib/db'
import { decode, encode } from '../src/lib/share'
import { itemsFrom, stripPlace, turnOf, type LiveData } from '../src/lib/social'
import { deloading, deloadWeek, stalled } from '../src/lib/deload'
import { makeSession } from '../src/lib/active'
import { smartTip } from '../src/lib/smart'
import type { Exercise, Session, Template } from '../src/lib/types'

const lib = new Map(LIBRARY.map(e => [e.id, e])); const D = 864e5
beforeEach(async () => { await wipe() })
describe('Vorlage teilen', () => {
  const push = TEMPLATES.find(t => t.id === 'tpl-push')!; const own: Exercise = { ...LIBRARY[0], id: 'meine', de: 'Judiths Spezialzug', custom: true, notes: 'privat' }
  it('kommt vollständig an, ohne Gewichte und Notizen, auch mit eigener Übung', async () => {
    const t: Template = { ...push, notes: 'geheim', items: [...push.items.map(i => ({ ...i, note: 'privat', sets: i.sets.map(s => ({ ...s, weight: 77 })) })), { id: 'x', exerciseId: 'meine', sets: [{ id: 'y', type: 'A', repMin: 5, repMax: 8 }] }] }; const code = encode(t, new Map([...lib, ['meine', own]])); expect(code.length).toBeLessThan(2500)
    const r = decode(`https://steinacher-designs.github.io/roek/#/teilen/${code}`); expect(r.name).toBe(push.name); expect(r.plan).toHaveLength(push.items.length + 1); expect(JSON.stringify(r)).not.toMatch(/77|geheim|privat/)
    const items = await itemsFrom(r.plan, await db.exercises.toArray()); expect(items[0].exerciseId).toBe(push.items[0].exerciseId); expect(items[0].sets.map(s => s.repMax)).toEqual(push.items[0].sets.map(s => s.repMax)); expect((await db.exercises.toArray()).filter(e => e.de === own.de)).toHaveLength(1)
  })
  it('weist Unsinn ab', () => { for (const x of ['', 'hallo', 'https://x/#/teilen/AAAAAAAAAAAAAAAAAAAAAAAA', '<script>alert(1)</script>']) expect(() => decode(x)).toThrow(/keine RØK-Vorlage/) })
})
describe('Leichte Woche', () => {
  const S = (day: number, w: number[]): Session => ({ id: `s${day}`, status: 'done', sport: 'strength', name: 'x', color: '#000', startedAt: Date.now() - day * D, pausedMs: 0, duration: 1, source: 'app', exercises: ['bankdruecken', 'kniebeuge', 'kreuzheben'].map((id, i) => ({ id: id + day, exerciseId: id, name: id, kind: 'weight', unilateral: false, primary: 'Brust', secondary: [], equipment: 'Langhantel', sets: [1, 2, 3].map(n => ({ id: `${day}${n}`, type: 'A' as const, done: true, weight: w[i], reps: 8, repMin: 6, repMax: 8 })) })) })
  const days = [26, 23, 20, 17, 13, 10, 7, 4, 1]
  it('schlägt nur bei echtem Stillstand nach vier Wochen vor', () => {
    const flat = days.map(d => S(d, [80, 100, 120])); expect(stalled(flat, lib, {})).toHaveLength(3); expect(stalled(days.map((d, i) => S(d, [80 + i * 2.5, 100 + i * 2.5, 120 + i * 2.5])), lib, {})).toEqual([]); expect(stalled(flat.slice(3), lib, {})).toEqual([]); expect(stalled(flat, lib, { deloadAsked: Date.now() - 5 * D })).toEqual([]); expect(stalled(flat.filter((_, i) => i < 2 || i > 5), lib, {})).toEqual([])
  })
  it('weniger Gewicht, ein Satz weniger, danach weiter wie davor', () => {
    const settings = { ...DEFAULT_SETTINGS, deload: deloadWeek() }; expect(deloading(settings)).toBe(true); const l = days.map(d => S(d, [80, 100, 120])); const ctx = { settings, sessions: l, exercises: lib, location: null }; const t = TEMPLATES.find(x => x.id === 'tpl-push')!
    const a = makeSession(ctx, { template: t }); const b = makeSession({ ...ctx, settings: DEFAULT_SETTINGS }, { template: t }); expect(a.deload).toBe(true); expect(a.exercises[0].sets.length).toBe(b.exercises[0].sets.length - 1); expect(smartTip(lib.get('bankdruecken'), l, ctx)).toMatchObject({ weight: 67.5, kind: 'down' })
    const after = [...l, { ...S(0.5, [67.5, 85, 100]), deload: true }]; expect(smartTip(lib.get('bankdruecken'), after, { settings: DEFAULT_SETTINGS })!.weight).toBe(82.5)
  })
})
it('Ort im Video wird unleserlich, die Länge bleibt', () => { const b = new TextEncoder().encode('moov....+47.5547+013.6493+0508.00/xyz'); const o = stripPlace(b); expect(o).toHaveLength(b.length); expect(new TextDecoder().decode(o)).toBe('moov....+00.0000+000.0000+0000.00/xyz') })
it('Wer ist dran', () => { const x = (now: string, done: number) => ({ now, ex: [{ id: 'a', name: 'A', done, total: 3 }] }); expect(turnOf(x('a', 0), x('a', 0), true)).toBe('me'); expect(turnOf(x('a', 1), x('a', 0), true)).toBe('you'); expect(turnOf(x('a', 1), x('b', 0), true)).toBeNull(); expect(turnOf(x('a', 3), x('a', 2), false)).toBe('you'); expect(turnOf(x('a', 3), x('a', 3), true)).toBeNull() })

describe('Abwechseln', () => {
  it('kommt damit klar, dass die andere Person gerade erst beigetreten ist', () => {
    const me = { now: 'a', ex: [{ id: 'a', name: 'A', done: 0, total: 3 }] }
    expect(turnOf(me, {} as LiveData, true)).toBeNull(); expect(turnOf(me, null, true)).toBeNull(); expect(turnOf(me, structuredClone(me), true)).toBe('me'); expect(turnOf(me, structuredClone(me), false)).toBe('you')
  })
})
