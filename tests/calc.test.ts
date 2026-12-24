import { describe, expect, it } from 'vitest'
import { buildWarmup, elapsed, epley, pctFrom, pctOf, platesFor, recalcWarmup, resolveRef, restLeft, roundTo, sessionStats, setLabels, setVolume, suggestProgression } from '../src/lib/calc'
import { parseNum, isoWeek, parseClock, weekStart, addDays } from '../src/lib/format'
import type { WSet } from '../src/lib/types'

const S = (type: WSet['type'], weight: number | null, reps: number | null, done = true): WSet => ({ id: Math.random() + '', type, weight, reps, done })
const PL = [25, 20, 15, 10, 5, 2.5, 1.25].map(kg => ({ kg, n: 4 }))

describe('Prozent und Rundung', () => {
  it('Master-Beispiele', () => {
    expect(pctOf(100, 20)).toBe(20); expect(pctOf(85, 60)).toBe(51); expect(roundTo(51, 2.5)).toBe(50)
    expect(pctOf(85, 20)).toBe(17); expect(roundTo(17, 2.5)).toBe(17.5); expect(pctFrom(100, 80)).toBe(80)
  })
  it('Auf- und Abrunden', () => { expect(roundTo(51, 2.5, 'up')).toBe(52.5); expect(roundTo(51, 2.5, 'down')).toBe(50); expect(roundTo(52.5, 2.5, 'up')).toBe(52.5); expect(roundTo(0.1 + 0.2, 0.1, 'up')).toBe(0.3) })
  it('Dezimalzahlen mit Komma und Punkt', () => { expect(parseNum('72,5')).toBe(72.5); expect(parseNum('72.5')).toBe(72.5); expect(parseNum('1.250,5')).toBe(1250.5); expect(parseNum('abc')).toBeNull(); expect(parseNum('')).toBeNull(); expect(parseNum(',5')).toBe(0.5) })
})
describe('1RM', () => {
  it('Epley, echte Einzelwiederholung bleibt real', () => { expect(epley(90, 1)).toBe(90); expect(epley(80, 8)).toBeCloseTo(101.33, 1); expect(epley(80, 0)).toBe(0) })
  it('Bezugsgewicht folgt der gewählten Quelle', () => {
    const m = { rm1: 90, e1rm: 101, max: 92 }
    expect(resolveRef({ refManual: 85, refSource: 'manual' }, m).value).toBe(85); expect(resolveRef({ refManual: 85, refSource: 'e1rm' }, m).value).toBe(101)
    expect(resolveRef({ refSource: 'planned', planned: 70 }, m).value).toBe(70); expect(resolveRef({}, m).value).toBeNull()
  })
})
describe('Satztypen', () => {
  it('nummeriert je Typ getrennt', () => expect(setLabels([S('W', 1, 1), S('W', 1, 1), S('A', 1, 1), S('D', 1, 1), S('A', 1, 1), S('F', 1, 1), S('B', 1, 1), S('D', 1, 1)])).toEqual(['W1', 'W2', '01', 'D1', '02', 'F1', 'B1', 'D2']))
})
describe('Aufwärmen', () => {
  const cfg = { enabled: true, round: true, auto: true, steps: [{ pct: 30, reps: 12, rest: 60 }, { pct: 60, reps: 8, rest: 60 }] }
  it('TEST 02: 100 kg ergibt 30 und 60 kg, nichts gilt als absolviert', () => { const w = buildWarmup(cfg, 100, 2.5, 'nearest'); expect(w.map(x => x.weight)).toEqual([30, 60]); expect(w.every(x => !x.done && x.ref === 100)).toBe(true) })
  it('beliebig viele Stufen, ohne Bezugsgewicht kein erfundener Wert', () => { const w = buildWarmup({ ...cfg, steps: [20, 30, 40, 50, 60, 75].map(pct => ({ pct, reps: 5, rest: 30 })) }, null, 2.5, 'nearest'); expect(w).toHaveLength(6); expect(w.every(x => x.weight === null)).toBe(true) })
  it('passt nur offene, unveränderte Sätze an', () => {
    const w = buildWarmup({ ...cfg, steps: [...cfg.steps, { pct: 80, reps: 1, rest: 60 }] }, 100, 2.5, 'nearest'); w[0].done = true; w[1].auto = false; w[1].weight = 55
    expect(recalcWarmup(w, cfg, 120, 2.5, 'nearest').map(x => x.weight)).toEqual([30, 55, 95])
    expect(recalcWarmup(w, { ...cfg, auto: false }, 120, 2.5, 'nearest')).toBe(w)
  })
})
describe('Scheibenrechner', () => {
  it('80 kg mit 20-kg-Stange', () => { const r = platesFor(80, 20, PL); expect(r.exact).toBe(true); expect(r.perSide).toEqual([{ kg: 20, n: 1 }, { kg: 10, n: 1 }]) })
  it('unter Stangengewicht', () => expect(platesFor(17.5, 20, PL).underBar).toBe(true))
  it('nicht erreichbar: Alternativen', () => { const r = platesFor(81, 20, PL); expect(r.exact).toBe(false); expect(r.below).toBe(80); expect(r.above).toBe(82.5) })
  it('begrenzter Bestand: findet Kombinationen, an denen Greedy scheitert', () => { const r = platesFor(80, 20, [{ kg: 25, n: 2 }, { kg: 15, n: 4 }]); expect(r.exact).toBe(true); expect(r.perSide).toEqual([{ kg: 15, n: 2 }]) })
  it('ungerade Einzelscheibe zählt nicht', () => expect(platesFor(60, 20, [{ kg: 20, n: 1 }]).exact).toBe(false))
})
describe('Volumen', () => {
  it('trennt Arbeits- und Gesamtvolumen', () => { const st = sessionStats({ exercises: [{ kind: 'weight', unilateral: false, sets: [S('W', 40, 10), S('A', 80, 8), S('A', 80, 7, false)] } as never] }); expect(st).toMatchObject({ workVolume: 640, totalVolume: 1040, work: 1, warm: 1, reps: 18, exercises: 1 }) })
  it('Übungstypen', () => { expect(setVolume(S('A', 10, 8), { kind: 'bwplus', unilateral: false }, 80)).toBe(720); expect(setVolume(S('A', 20, 8), { kind: 'assist', unilateral: false }, 80)).toBe(480); expect(setVolume(S('A', 20, 10), { kind: 'weight', unilateral: true })).toBe(400) })
})
describe('Progression', () => {
  const p = { enabled: true, repMin: 6, repMax: 8, sets: 3, step: 2.5 }
  it('schlägt nach drei vollen Sätzen 72,5 kg vor', () => expect(suggestProgression([S('W', 40, 12), S('A', 70, 8), S('A', 70, 8), S('A', 70, 8)], p)).toBe(72.5))
  it('sonst kein Vorschlag', () => { expect(suggestProgression([S('A', 70, 8), S('A', 70, 8), S('A', 70, 7)], p)).toBeNull(); expect(suggestProgression([S('W', 70, 8), S('A', 70, 8), S('A', 70, 8)], p)).toBeNull(); expect(suggestProgression([S('A', 70, 8), S('A', 70, 8), S('A', 70, 8)], { ...p, enabled: false })).toBeNull() })
})
describe('Zeit', () => {
  it('rechnet aus Zeitstempeln', () => { const s = { startedAt: 0, pausedMs: 10_000, pausedAt: null, endedAt: null }; expect(elapsed(s, 100_000)).toBe(90); expect(elapsed({ ...s, pausedAt: 50_000 }, 100_000)).toBe(40); expect(restLeft({ endsAt: 5000 }, 1000)).toBe(4); expect(restLeft({ endsAt: 5000 }, 9000)).toBe(0) })
  it('Kalenderwoche und Datumsrechnung', () => { expect(isoWeek('2026-12-24')).toEqual({ year: 2026, week: 52 }); expect(isoWeek('2027-01-01')).toEqual({ year: 2026, week: 53 }); expect(isoWeek('2024-12-30')).toEqual({ year: 2025, week: 1 }); expect(weekStart('2026-12-24')).toBe('2026-12-21'); expect(addDays('2026-03-28', 2)).toBe('2026-03-30') })
  it('mm:ss lesen', () => { expect(parseClock('24:30')).toBe(1470); expect(parseClock('1:05:00')).toBe(3900); expect(parseClock('x')).toBeNull() })
})
