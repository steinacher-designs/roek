import { describe, expect, it } from 'vitest'
import { DEFAULT_ADAPT, index, pulseLoad, readiness, zoneOfPulse } from '../src/lib/adapt'
import { advice, bedtime, clockOf, debt, DEFAULT_VITAL, links, minOf, night, normals, pulseDrop, regularity, scale, sleepNeed, sleepScore, strain, zones } from '../src/lib/vital'
import { addDays, dayKey } from '../src/lib/format'
import type { BodyEntry, Session } from '../src/lib/types'

const D = '2026-11-20'; const b = (key: string, back: number, value: number, src = 'band') => ({ id: `${key}:${addDays(D, -back)}`, key, date: addDays(D, -back), value, src }) as BodyEntry
const ses = (back: number, sets: number, hr?: number[]) => ({ id: `s${back}`, status: 'done', sport: 'strength', startedAt: new Date(`${addDays(D, -back)}T17:00:00`).getTime(), pausedMs: 0, duration: 3600, watch: hr ? { source: 'band', hr } : null, exercises: [{ exerciseId: 'x', kind: 'weight', sets: Array.from({ length: sets }, () => ({ type: 'A', done: true, weight: 60, reps: 8, rir: 2 })) }] }) as unknown as Session
const ix = (body: BodyEntry[], sessions: Session[] = [], move = true) => index({ sessions, activities: [], body, maxHr: 190, move }, DEFAULT_ADAPT)
const many = (key: string, n: number, f: (i: number) => number, from = 0) => Array.from({ length: n }, (_, i) => b(key, i + from, f(i)))

describe('Belastung', () => {
  it('Skala steigt immer langsamer und bleibt unter 20', () => { expect(scale(0)).toBe(0); expect(scale(18)).toBe(11.9); expect(scale(36)).toBeLessThan(2 * scale(18)); expect(scale(400)).toBeLessThanOrEqual(20) })
  it('trennt Muskeln, Kreislauf und Alltag', () => { const hr = Array(120).fill(150); const x = ix(many('steps', 20, i => (i ? 6000 : 12000)), [ses(0, 16, hr)]); const s = strain(x, D); expect(s.muscle).toBe(16); expect(s.cardio).toBeCloseTo(4.5, 1); expect(s.move).toBe(3); expect(s.load).toBeCloseTo(23.5, 1); expect(s.target).toBeNull() })
  it('ohne Band zählt der Alltag in ADAPT nicht mit', () => { const body = many('steps', 20, i => (i ? 6000 : 14000)); expect(strain(ix(body, [ses(0, 16)], false), D).load).toBe(16) })
  it('Tagesziel sinkt mit der Bereitschaft und steigt nie über das Übliche', () => { const l = Array.from({ length: 12 }, (_, i) => ses(i * 3 + 1, 18)); const x = ix([], l); const r = (score: number) => ({ score }) as never; const top = strain(x, D, r(95)).target!; expect(strain(x, D, r(70)).target).toEqual(top); expect(top[1]).toBe(scale(18 * 1.1)); expect(strain(x, D, r(40)).target![1]).toBeLessThan(top[0] + 1) })
  it('fehlender Puls ist keine Null', () => { expect(zoneOfPulse(0, 190)).toBe(-1); expect(pulseLoad([0, 0, 0, 0], 190)).toBe(0); expect(zones([0, 0, 0, 0, 0, 120], 190)).toBeNull(); expect(zones([100, 120, 140, 160, 175, 0], 190)).toEqual([0.5, 0.5, 0.5, 0.5, 0.5]); expect(zones(undefined, 190)).toBeNull() })
  it('Erholung zwischen den Sätzen braucht vier Messungen', () => { const hr = [90, 130, 135, 118, 105, 130, 135, 120, 104, 131, 134, 116, 100, 130, 133, 115, 100, 96]; const at = [1, 5, 9, 13].map(i => i * 30e3 + 1); expect(pulseDrop(0, hr, at)).toBe(32); expect(pulseDrop(0, hr, at.slice(0, 3))).toBeNull() })
})
describe('Schlaf', () => {
  it('Zeiten rund um Mitternacht', () => { expect(minOf('23:30')).toBe(330); expect(minOf('06:30')).toBe(750); expect(clockOf(330)).toBe('23:30'); expect(clockOf(-30)).toBe('17:30') })
  it('fehlende Nächte zählen nicht als Defizit', () => { const x = ix([0, 1, 3, 5].map(i => b('sleep', i, 7))); expect(debt(x, D, 8)).toBe(4); expect(debt(ix([b('sleep', 0, 5)]), D, 8)).toBeNull(); expect(debt(ix(many('sleep', 7, () => 8.5)), D, 8)).toBe(0) })
  it('Bedarf, Mittagsschlaf und Schlafenszeit', () => { const body = [...many('sleep', 14, () => 7), ...many('bed', 14, () => 330), ...many('wake', 14, () => 780)]; const n = sleepNeed(ix(body), D, DEFAULT_VITAL); expect(n).toMatchObject({ base: 8, debt: 0.75, nap: 0 }); expect(n.total).toBe(8.75); expect(sleepNeed(ix([...body, b('nap', 0, 0.5, 'own')]), D, DEFAULT_VITAL).total).toBe(8.25); const t = bedtime(ix(body), D, DEFAULT_VITAL)!; expect(t.from).toBe('usual'); expect(clockOf(t.at)).toBe('22:00'); expect(clockOf(bedtime(ix(body), D, { ...DEFAULT_VITAL, wake: '06:00' }, '07:30')!.wake)).toBe('06:00'); expect(bedtime(ix([]), D, DEFAULT_VITAL)).toBeNull() })
  it('Score mit und ohne Zeiten, Regelmäßigkeit ab fünf Nächten', () => { const s = sleepScore(ix(many('sleep', 10, () => 8)), D, DEFAULT_VITAL)!; expect(s.parts).toHaveLength(1); expect(s.score).toBe(100); expect(sleepScore(ix([]), D, DEFAULT_VITAL)).toBeNull(); const t = (f: (i: number) => number) => ix([...many('sleep', 10, () => 7), ...many('bed', 10, i => 330 + f(i)), ...many('wake', 10, i => 760 + f(i))]); expect(regularity(t(() => 0), D)).toBe(100); expect(regularity(t(i => (i % 2) * 180), D)).toBeLessThan(40); expect(night(ix([b('sleep', 0, 6), b('c:sleep', 0, 7.5, 'own')]), D)!.h).toBe(7.5) })
})
describe('Normalbereiche', () => {
  it('erst ab 14 Werten und nur vorhandene Größen', () => { const n = normals(ix([...many('rhr', 20, i => (i ? 54 + (i % 3) : 66)), ...many('sleep', 5, () => 7)]), D); expect(n.map(x => x.key)).toEqual(['rhr', 'sleep']); expect(n[0].state).toBe('high'); expect(n[1].state).toBeNull() })
  it('alte Werte gelten nicht als heutige', () => expect(normals(ix(many('rhr', 20, () => 55, 5)), D)[0].v).toBeNull())
})
describe('Eine gemeinsame Regeneration', () => {
  it('Band und ADAPT verwenden dieselbe Rechnung', () => { const x = ix([...many('sleep', 20, i => (i ? 7.5 + (i % 3) * 0.2 : 5.5)), ...many('rhr', 20, i => (i ? 54 + (i % 2) : 61))]); const r = readiness(x, D, DEFAULT_ADAPT); expect(r.score).toBeLessThan(45); expect(r.factors.map(f => f.id).sort()).toEqual(['rhr', 'sleep']); expect(advice(r, strain(x, D, r), { planned: null, done: false })).toMatch(/leicht|Ruhetag/) })
})
describe('Tagebuch', () => {
  const T = dayKey(); const e = (key: string, back: number, value: number) => ({ id: `${key}:${addDays(T, -back)}`, key, date: addDays(T, -back), value }) as BodyEntry; const c = { ...DEFAULT_VITAL, items: ['alcohol'] }
  const make = (n: number, effect: number) => { const l: BodyEntry[] = []; for (let i = 1; i <= n; i++) { const y = i % 3 === 0; l.push(e('j:alcohol', i, y ? 1 : 0), e('sleep', i - 1, 7.5 + (i % 2) * 0.2 - (y ? effect : 0))) } return l }
  const run = (l: BodyEntry[]) => links(index({ sessions: [], activities: [], body: l }, DEFAULT_ADAPT), l, c, DEFAULT_ADAPT)
  it('schweigt bei zu wenig Einträgen', () => { const r = run(make(15, 1)); expect(r.list).toEqual([]); expect(r.need).toBe(6) })
  it('nennt deutliche Unterschiede mit Anzahl und erfindet keine', () => { const r = run(make(30, 1)); expect(r.list[0]).toMatchObject({ id: 'alcohol:sleep', flat: false, yes: 10, no: 20 }); expect(r.list[0].text).toBe('Nach Alkohol im Schnitt 60 min weniger Schlaf.'); expect(run(make(30, 0)).list.every(x => x.flat)).toBe(true) })
})
