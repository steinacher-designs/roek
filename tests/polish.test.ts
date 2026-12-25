import { describe, expect, it } from 'vitest'
import { fitTemplate, proposals, spread } from '../src/lib/start'
import { hello } from '../src/screens/Home'
import { TEMPLATES, DEFAULT_SETTINGS } from '../src/data/templates'
import { LIBRARY } from '../src/data/exercises'
import { addDays, dayKey, diffDays, isoWeek, weekStart } from '../src/lib/format'
import { maxesOf, exercisePoints, records, streak, summarize } from '../src/lib/stats'
import type { Activity, Session } from '../src/lib/types'

const S = DEFAULT_SETTINGS
const all = { strength: true, run: true, ride: true }
describe('Begrüßung', () => {
  it('Vorname klein, ohne Namen neutral, nach Tageszeit', () => {
    expect(hello('Judith', 14)).toBe('hello, judith :)'); expect(hello('  Judith Steinacher ', 14)).toBe('hello, judith :)'); expect(hello('', 8)).toBe('hello :)'); expect(hello('   ', 20)).toBe('hello :)')
    expect(hello('Judith', 7)).toBe('good morning, judith :)'); expect(hello('Judith', 19)).toBe('good evening, judith :)'); expect(hello('ÖZGE', 12)).toBe('hello, özge :)'); expect(hello('Maximilian-Alexander', 20)).toBe('hello, maximilian-alexander :)')
  })
})
describe('Wochenvorschlag', () => {
  it('nie außerhalb der gewählten Tage, nie mehr Einheiten als gewünscht, nie abgewählte Sportarten', () => {
    const tpl = new Map(TEMPLATES.map(t => [t.id, t]))
    for (let mask = 0; mask < 128; mask++) for (let n = 1; n <= 9; n++) for (const sports of [all, { strength: true, run: false, ride: false }, { strength: false, run: true, ride: false }, { strength: true, run: false, ride: true }, { strength: false, run: false, ride: false }]) for (const experience of ['', 'Einsteiger', 'Wettkampf']) {
      const prefDays = [0, 1, 2, 3, 4, 5, 6].filter(i => mask & (1 << i)); const l = proposals({ ...S, prefDays, daysPerWeek: n, sports, experience })
      expect(l[l.length - 1].id).toBe('none')
      for (const p of l) { if (p.id === 'none') continue; const on = p.days.map((x, i) => (x ? i : -1)).filter(i => i >= 0)
        expect(on.length).toBeGreaterThan(0); expect(on.length).toBeLessThanOrEqual(Math.min(n, 7)); if (prefDays.length) expect(on.every(i => prefDays.includes(i))).toBe(true)
        for (const id of p.days) if (id) { const t = tpl.get(id)!; expect(t, id).toBeTruthy(); expect(sports[t.sport as 'run']).toBe(true); if (experience === 'Einsteiger') expect(id).not.toBe('tpl-intervall') } }
      if (!sports.strength && !sports.run && !sports.ride) expect(l).toHaveLength(1)
    }
  })
  it('sechs Einheiten Hybrid wie gewohnt, Ziel bestimmt die Reihenfolge', () => {
    expect(proposals({ ...S, sports: all, daysPerWeek: 6, goal: 'Hybrid', experience: 'Fortgeschritten' })[0].days).toEqual(['tpl-push', 'tpl-run', 'tpl-pull', 'tpl-cycle', 'tpl-legs', 'tpl-longrun', null])
    expect(proposals({ ...S, sports: all, goal: 'Ausdauer' })[0].id).toBe('endu'); expect(proposals({ ...S, sports: all, goal: 'Maximalkraft', daysPerWeek: 5 })[0].id).toBe('ul')
  })
  it('verteilt gleichmäßig und lässt den Sonntag eher frei', () => { expect(spread(3, [])).toHaveLength(3); expect(spread(3, []).includes(6)).toBe(false); expect(spread(6, [])).toEqual([0, 1, 2, 3, 4, 5]); expect(spread(2, [1, 2, 5])).toEqual([1, 5]); expect(spread(5, [0, 3])).toEqual([0, 3]) })
  it('tauscht nur Übungen, für die ein Gerät fehlt', () => {
    const ex = new Map(LIBRARY.map(e => [e.id, e]))
    for (const t of TEMPLATES.filter(x => x.sport === 'strength')) {
      expect(fitTemplate(t, ex, S.equipment)).toBeNull()
      for (const eq of [['Kurzhantel', 'Körpergewicht'], ['Körpergewicht'], ['Maschine', 'Kabelzug']]) { const n = fitTemplate(t, ex, eq); if (!n) continue; expect(n.items.every(i => eq.includes(ex.get(i.exerciseId)!.equipment))).toBe(true); expect(new Set(n.items.map(i => i.exerciseId)).size).toBe(n.items.length) }
    }
  })
})
const ses = (id: string, at: number, sets: [number, number][], ex = 'bankdruecken'): Session => ({ id, status: 'done', sport: 'strength', name: 'T', color: '#000', source: 'app', startedAt: at, endedAt: at, pausedMs: 0, duration: 3600, exercises: [{ id: id + 'x', exerciseId: ex, name: 'B', kind: 'weight', unilateral: false, primary: 'Brust', secondary: [], equipment: 'Langhantel', sets: sets.map(([weight, reps], i) => ({ id: `${id}${i}`, type: 'A', done: true, weight, reps })) }] }) as Session
describe('Auswertung an Grenzen', () => {
  it('geschätztes Maximum nennt den Satz, aus dem es stammt', () => { const m = maxesOf(exercisePoints([ses('a', 1e12, [[100, 1], [90, 8]])], 'bankdruecken')); expect(m.e1rm).toBeCloseTo(114, 0); expect(m.e1rmFrom).toBe('90 × 8') })
  it('Jahreswechsel und Zeitumstellung', () => {
    expect(isoWeek('2026-12-31')).toEqual({ year: 2026, week: 53 }); expect(isoWeek('2027-01-03')).toEqual({ year: 2026, week: 53 }); expect(isoWeek('2027-01-04')).toEqual({ year: 2027, week: 1 })
    for (let d = '2026-01-01'; d < '2028-01-01'; d = addDays(d, 1)) { expect(diffDays(addDays(d, 1), d)).toBe(1); expect(addDays(weekStart(d), 7)).toBe(weekStart(addDays(d, 7))) }
    const late = new Date(2026, 11, 31, 23, 40).getTime(); const w = weekStart('2026-12-31'); expect(dayKey(late)).toBe('2026-12-31'); expect(summarize([ses('s', late, [[50, 5]])], [], w, addDays(w, 6)).strength).toBe(1); expect(summarize([ses('s', late, [[50, 5]])], [], '2027-01-01', '2027-01-07').strength).toBe(0)
  })
  it('Serie über den Jahreswechsel, mit Pause dazwischen', () => {
    const s: Session[] = []; for (const d of ['2026-12-14', '2026-12-16', '2026-12-28', '2027-01-02', '2027-01-04', '2027-01-06']) s.push(ses(d, new Date(`${d}T18:00:00`).getTime(), [[50, 5]]))
    expect(streak(s, [], [{ id: 'b', from: '2026-12-21', to: '2026-12-27' } as never], () => 2, '2027-01-08')).toBe(3); expect(streak(s, [], [], () => 2, '2027-01-08')).toBe(2)
  })
  it('erster Eintrag ist kein Rekord, Aufwärmsätze zählen nie', () => { const a = ses('a', 1, [[80, 5]]); const b = ses('b', 2, [[85, 5]]); b.exercises[0].sets.unshift({ id: 'w', type: 'W', done: true, weight: 120, reps: 1 }); const r = records([b, a]); expect(r).toHaveLength(1); expect(r[0].value).toBe(85) })
  it('Ausdauer zählt nur nach Tag der Aufzeichnung', () => { const a = { id: '1', sport: 'run', name: 'L', startedAt: 0, day: '2027-01-01', duration: 1800, distance: 5000, source: 'garmin' } as Activity; expect(summarize([], [a], '2026-12-28', '2027-01-03').km).toBe(5) })
})
