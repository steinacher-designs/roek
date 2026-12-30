import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { BandClient, latin, setLine, type FiveMin } from '../band/link/client.js'
import { makeCore, SOURCE, VERSION } from '../band/simulator/core.gen.js'
import { createBand } from '../band/simulator/device.js'
import bundle from '../band/firmware/build/bundle.json'
import { db } from '../src/lib/db'
import { everyday } from '../src/lib/recap'
import { dayNo, dayValues, matchSession, pulseStats, shortId, signature, steps } from '../src/band/plan'
import { keepDays } from '../src/band/store'
import type { Session, WSet } from '../src/lib/types'

const set = (id: string, type: WSet['type'], p: Partial<WSet> = {}) => ({ id, type, weight: 60, reps: null, repMin: 8, repMax: 10, done: false, ...p }) as WSet
const ses = (ex: [string, WSet[], string?][], focus = 'e0') => ({ id: 'abc-123-def-456', name: 'T', sport: 'strength', status: 'active', startedAt: 1e12, pausedMs: 0, duration: 3600, focus, exercises: ex.map(([name, sets, superset], i) => ({ id: `e${i}`, exerciseId: `x${i}`, name, kind: 'weight', sets, superset: superset ?? null })) }) as unknown as Session

describe('Plan fürs Armband', () => {
  it('nennt Übung, Satz, Gewicht und Wiederholungen und trennt Aufwärmsätze', () => {
    const l = steps(ses([['Bankdrücken', [set('a', 'W', { weight: 40 }), set('b', 'A'), set('c', 'A', { reps: 9 })]]]), x => (x.type === 'W' ? 60 : 120))
    expect(l.map(x => [x.set, x.line.kind, x.line.of, x.line.reps, x.line.rest])).toEqual([['a', 'W', '1/1', '8-10 Wdh.', 60], ['b', 'A', '1/2', '8-10 Wdh.', 120], ['c', 'A', '2/2', '9 Wdh.', 120]]); expect(l[0].line.weight).toBe('40 kg')
  })
  it('erledigte Sätze stehen vorne, Abhaken in der Reihenfolge ändert den Plan nicht', () => {
    const s = ses([['A', [set('a', 'A'), set('b', 'A')]], ['B', [set('c', 'A')]]]); const one = signature(steps(s, () => 90)); s.exercises[0].sets[0].done = true; s.exercises[0].sets[0].doneAt = 5; const l = steps(s, () => 90)
    expect(l.map(x => x.set)).toEqual(['a', 'b', 'c']); expect(l[0].done).toBe(true); expect(signature(l)).toBe(one); s.focus = 'e1'; expect(signature(steps(s, () => 90))).not.toBe(one)
  })
  it('zeigt den Vorwert vom letzten Mal, wenn noch nichts eingetragen ist', () => { const s = ses([['A', [set('a', 'A', { weight: null })]]]); expect(steps(s, () => 90)[0].line.weight).toBe(''); const l = steps(s, () => 90, () => set('g', 'A', { weight: 72.5, reps: 7 }))[0].line; expect([l.weight, l.reps]).toEqual(['72,5 kg', '8-10 Wdh.']) })
  it('jede Zeile passt in den Speicherplatz am Armband', () => { const x = setLine({ name: 'Einarmiges Kurzhantelrudern auf der Schrägbank mit Pause – Variante', kind: 'A', of: '12/12', weight: '102,5 kg', reps: '10-12 Wdh.', rest: 180 }); expect(x.length).toBeLessThanOrEqual(63); expect(x.endsWith('|A|12/12|102,5 kg|10-12 Wdh.|180')).toBe(true); expect(latin('Zug – 5 kg 💪 „x“')).toBe('Zug - 5 kg  x') })
})

describe('Zuordnung und Puls', () => {
  it('gleiche Kennung gewinnt, sonst mindestens die Hälfte der Zeit', () => { const a = { id: 'abc-123-def-456', startedAt: 1e12, endedAt: 1e12 + 36e5, duration: 3600 }; const w = { id: shortId(a.id), start: 5, end: 6 }; expect(matchSession(w, [a])).toBe(a); expect(matchSession({ id: 'frei', start: 1e9 + 60, end: 1e9 + 3500 }, [a])).toBe(a); expect(matchSession({ id: 'frei', start: 1e9 + 3400, end: 1e9 + 7000 }, [a])).toBeNull() })
  it('ohne genug verlässliche Werte gibt es keinen Durchschnitt', () => { expect(pulseStats([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 120, 121, 122, 0])).toMatchObject({ avgHr: null, maxHr: null }); expect(pulseStats([100, 120, 0, 140, 120])).toMatchObject({ avgHr: 120, maxHr: 140 }) })
})

describe('Pulsmessung', () => {
  const E = { sum: (a: number[]) => a.reduce((x, y) => x + y, 0) }
  const H = { g: {}, conv: (a: number[], b: number[], o: number) => { let r = 0; for (let i = 0; i < a.length; i++) r += a[i] * b[i + o]; return r } }
  // Wie am Armband: 25 Werte je Sekunde, alle zwei Sekunden eine Auswertung
  const run = (f: (t: number) => number, sec = 30) => { const n = () => 0; const { RBPulse } = makeCore(H, E, n, n, n, n); const p = new RBPulse(H); const l: number[] = []; for (let i = 1; i <= 25 * sec; i++) { p.push(f(i / 25)); const v = i % 50 === 0 && p.calc(); if (v) l.push(v) } return l }
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5
  it('erkennt einen klaren Puls', () => { for (const b of [55, 72, 110, 150]) { const l = run(t => 0.5 + 0.004 * Math.sin((t * b * Math.PI) / 30) + rnd() * 0.0008); expect(l.length).toBeGreaterThan(5); expect(Math.max(...l.map(v => Math.abs(v - b)))).toBeLessThanOrEqual(3) } })
  it('liefert bei reinem Rauschen und ohne Signal keinen Wert', () => { let n = 0; for (let i = 0; i < 40; i++) n += run(() => 0.5 + rnd() * 0.004, 60).length; expect(n / (40 * 27)).toBeLessThan(0.02); expect(run(() => 0.5)).toEqual([]) })
})

describe('Schlagschwankung, Versuch', () => {
  const E = {}; const H = { g: {}, conv: () => 0 }; const n = () => 0; const { RBBeat } = makeCore(H, E, n, n, n, n) as unknown as { RBBeat: new () => { push: (v: number, t: number) => void; end: () => [number, number] | null; bad: number } }
  const gauss = (() => { let s = 11; const u = () => (s = (s * 16807) % 2147483647) / 2147483647; return () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u()) })()
  /** Künstlicher Lichtpuls mit bekannten Schlagabständen. jitter: Ungenauigkeit des Taktgebers in ms */
  const run = (rr: number, sd: number, noise: number, jitter = 0, bad = 0) => { const at = [0]; const iv: number[] = []; while (at[at.length - 1] < 62000) { const x = rr + gauss() * sd; iv.push(x); at.push(at[at.length - 1] + x) } let q = 0; for (let i = 1; i < iv.length; i++) q += (iv[i] - iv[i - 1]) ** 2; const true_ = Math.sqrt(q / (iv.length - 1)); const b = new RBBeat(); let k = 0; for (let t = 0; t < 60000; t += 40) { const tt = t + Math.abs(gauss()) * jitter; while (at[k + 1] <= tt) k++; const p = tt - at[k]; b.push(0.5 + 0.004 * Math.exp(-(((p - 180) / 90) ** 2)) + 0.0012 * Math.exp(-(((p - 420) / 110) ** 2)) + gauss() * noise, tt) } b.bad = bad; return { true_, r: b.end() } }
  it('trifft bekannte Werte auf wenige Millisekunden', () => { for (const [rr, sd] of [[1100, 40], [1000, 25], [900, 60]]) { const { true_, r } = run(rr, sd, 0.00005, 2); expect(r).not.toBeNull(); expect(Math.abs(r![1] - true_)).toBeLessThan(true_ * 0.2 + 4); expect(Math.abs(r![0] - 60000 / rr)).toBeLessThanOrEqual(2) } })
  it('ohne sauberes Signal oder mit Bewegung gibt es keinen Wert', () => { expect(run(1000, 30, 0.004).r).toBeNull(); expect(run(1000, 30, 0.00005, 2, 9).r).toBeNull(); const b = new RBBeat(); for (let i = 0; i < 1500; i++) b.push(0.5, i * 40); expect(b.end()).toBeNull() })
})

describe('Tageswerte', () => {
  beforeEach(async () => { await db.body.clear(); await db.meta.clear() })
  const quiet = (i: number): FiveMin => [0, 0, i % 2 ? 0 : 55]; const busy = (): FiveMin => [40, 40, 80]; const k = 20000
  it('Nacht zählt zum Tag des Aufwachens, Lücken bleiben leer', () => {
    const before = Array.from({ length: 288 }, (_, i) => (i >= 276 ? quiet(i) : busy())); const day = Array.from({ length: 288 }, (_, i) => (i < 72 ? quiet(i) : i < 200 ? busy() : null)); const v = dayValues(k, day, before)
    expect(v.sleep).toBeGreaterThan(6.4); expect(v.sleep).toBeLessThan(7.6); expect(v.rhr).toBe(55); expect(v.steps).toBe(128 * 40); expect(v.pulse[23]).toBeNull(); expect(v.pulse[3]).toBe(55)
  })
  it('Zeiten, Ruhe, aktive Minuten und Nickerchen', () => {
    const before = Array.from({ length: 288 }, (_, i) => (i >= 276 ? quiet(i) : busy())); const day = Array.from({ length: 288 }, (_, i): FiveMin => (i < 72 ? [0, 0, i % 2 ? 0 : 55, i % 6 === 0 ? 48 : 0] : i >= 168 && i < 175 ? [0, 1, 58] : i >= 200 && i < 206 ? [520, 90, 110] : busy())); const v = dayValues(k, day, before)
    expect(v.nap).toMatchObject({ from: '14:00', h: 0.58 }); expect(v.amin).toBe(30); expect(v.hrv).toBe(48); expect(v.bed! / 60).toBeGreaterThan(4.5); expect(v.wake! / 60).toBeLessThan(12.6); expect(v.eff).toBeGreaterThan(90)
    expect(dayValues(k, day.map(x => (x && x[2] === 58 ? [0, 1, 80] : x)) as FiveMin[], before).nap).toBeNull()
  })
  it('ohne getragenes Armband entstehen keine Werte', () => { const n = Array.from({ length: 288 }, () => null); expect(dayValues(k, n, n)).toMatchObject({ steps: null, sleep: null, rhr: null }); const table = Array.from({ length: 288 }, () => [0, 0, 0] as FiveMin); expect(dayValues(k, table, table)).toMatchObject({ sleep: null, rhr: null }) })
  it('Werte anderer Geräte werden nie überschrieben', async () => {
    await db.body.bulkPut([{ id: 'sleep:2024-10-04', key: 'sleep', date: '2024-10-04', value: 8, src: 'garmin' }, { id: 'steps:2024-10-04', key: 'steps', date: '2024-10-04', value: 1, src: 'band' }] as never[]); const day = { date: '2024-10-04', steps: 900, sleep: 6, from: '23:00', to: '05:00', rhr: 52, pulse: [60], worn: 900 }; await keepDays([day])
    expect((await db.body.get('sleep:2024-10-04'))).toMatchObject({ value: 8, src: 'garmin', all: { garmin: 8, band: 6 } }); expect((await db.body.get('steps:2024-10-04'))!.value).toBe(900); expect(await db.body.get('rhr:2024-10-04')).toMatchObject({ value: 52, src: 'band' })
  })
  it('Rückblick: nur Werte vom Armband und erst ab sieben Tagen', () => { const l = (n: number, src: string) => Array.from({ length: n }, (_, i) => ({ id: `${i}`, key: 'steps', date: `2026-11-${String(i + 1).padStart(2, '0')}`, value: 8000, src })) as never[]; const r = { from: '2026-11-01', to: '2026-11-30' }; expect(everyday(l(6, 'band'), r)).toBeNull(); expect(everyday(l(20, 'garmin'), r)).toBeNull(); expect(everyday(l(9, 'band'), r)).toMatchObject({ kind: 'list', items: [['Schritte', '8.000']] }) })
})

describe('Verbindung mit dem nachgestellten Armband', () => {
  beforeEach(() => { vi.useFakeTimers({ now: new Date('2026-12-29T10:00:00') }) }); afterEach(() => { vi.useRealTimers() })
  const link = () => { const seen: [string, any][] = []; let code = ''; const c: { v: BandClient } = {} as never; const s = createBand({ quick: true, onText: x => c.v.rx(x) }); c.v = new BandClient({ write: x => { s.rx(x) }, on: (t, v) => { seen.push([t, v]) } }); s.connect(); void c.v.hello(); code = String(s.app.dbg().pair ?? ''); return { s, c: c.v, seen, code } } // eslint-disable-line @typescript-eslint/no-explicit-any
  const go = async <T,>(p: Promise<T>, ms = 7000) => { let r: { v?: T; e?: Error } = {}; void p.then(v => (r = { v }), e => (r = { e })); await vi.advanceTimersByTimeAsync(ms); if (r.e) throw r.e; return r.v as T }
  it('ohne Code gibt das Armband nichts heraus', async () => { const { c, s } = link(); await expect(go(c.day(dayNo()))).rejects.toThrow(); expect(c.ready).toBe(false); s.stop() })
  it('koppelt mit Code, führt durchs Training und meldet bestätigte Sätze', async () => {
    const { c, s, seen, code } = link(); expect(code).toMatch(/^\d{4}$/); const key = await go(c.pair(code)); expect(key).toMatch(/^[0-9a-f]{16}$/); expect(seen.some(x => x[0] === 'ready')).toBe(true); const st = await go(c.status()); expect(st).toMatchObject({ demo: 1, hw: 'SIM', v: VERSION })
    const l = [{ name: 'Bankdrücken', kind: 'A', of: '1/2', weight: '80 kg', reps: '8 Wdh.', rest: 90 }, { name: 'Bankdrücken', kind: 'A', of: '2/2', weight: '80 kg', reps: '8 Wdh.', rest: 90 }]; await go(c.setPlan('w1', Date.now(), l)); void c.position(0, null); await vi.advanceTimersByTimeAsync(100)
    s.press(); await vi.advanceTimersByTimeAsync(1500); s.release(); await vi.advanceTimersByTimeAsync(500); expect(seen.find(x => x[0] === 'set')?.[1]).toMatchObject({ w: 'w1', i: 0 }); const day = await go(c.day(dayNo() - 1)); expect(day).toHaveLength(288); s.stop()
  })
})

it('Simulator, RØK und Armband haben denselben Stand', () => { expect(bundle.version).toBe(VERSION); const src = ['analyse', 'sense', 'core'].map(f => readFileSync(`band/firmware/core/${f}.js`, 'utf8')).join('\n'); expect(createHash('sha256').update(src).digest('hex').slice(0, 16)).toBe(SOURCE) })
