import { beforeEach, describe, expect, it } from 'vitest'
import { LIBRARY } from '../src/data/exercises'
import { wipe } from '../src/lib/db'
import { fromDisp, kg, setUnit, setUnits, toDisp, unitFor } from '../src/lib/format'
import { resolveUnits } from '../src/lib/units'
import { mergeMoves } from '../src/lib/merge'
import { MOVES, stepOf } from '../src/data/moves'
import { search } from '../src/lib/search'
import { expand } from '../src/lib/routine'

beforeEach(async () => { await wipe() })
const find = (q: string) => search(LIBRARY, q, x => x.de, x => `${x.en} ${x.primary} ${x.equipment}`).sort((a, b) => b.s - a.s).map(r => r.x.de)
describe('Suche', () => {
  const move = (q: string) => search(MOVES, q, m => m.name, m => `${m.area} ${m.gear ?? ''} ${m.cat}`).sort((a, b) => b.s - a.s).map(r => r.x.name)
  it('Beispiele aus der Vorgabe', () => { expect(find('bank')[0]).toMatch(/Bank/i); expect(find('bench')).toContain('Bankdrücken'); expect(find('schulter').length).toBeGreaterThan(5); expect(move('arm').slice(0, 3).join()).toMatch(/Armkreisen/); expect(move('Arme kreisen').join()).toMatch(/Armkreisen/); expect(find('druecken').length).toBeGreaterThan(5); expect(find('druecken')).toEqual(find('drücken')); expect(find('drucken')).toEqual(find('DRÜCKEN')) })
  it('Teilwörter in beliebiger Reihenfolge, Bindestrich egal, leer zeigt alles', () => { expect(find('hantel kurz bank')).not.toHaveLength(0); expect(find('')).toHaveLength(LIBRARY.length); expect(find('   ')).toHaveLength(LIBRARY.length); expect(find('xqzw')).toHaveLength(0) })
  it('englische Begriffe finden deutsche Aufwärmübungen', () => { for (const q of ['hip', 'treadmill', 'shoulder', 'neck', 'lunge']) expect(move(q), q).not.toHaveLength(0) })
})
describe('Einheit je Übung', () => {
  it('rechnet genau um und ohne Drift', () => { setUnit('kg'); setUnits(new Map([['a', 'lb']])); expect(kg(50, unitFor('a'))).toBe('110,23 lb'); expect(kg(50, unitFor('b'))).toBe('50 kg'); let v = 50; for (let i = 0; i < 1000; i++) v = fromDisp(toDisp(v, 'lb'), 'lb'); expect(v).toBeCloseTo(50, 9); setUnits(new Map()) })
  it('Ort vor Übung vor Profil', () => { const l = [{ id: 'x', unit: 'lb' }, { id: 'y' }] as never; expect(resolveUnits(l, { units: { x: 'kg' } } as never).get('x')).toBe('kg'); expect(resolveUnits(l, null).get('x')).toBe('lb'); expect(resolveUnits(l, null).has('y')).toBe(false) })
})
describe('Eigene Aufwärmübungen', () => {
  const m = { id: 'e', name: 'Hüftwelle', cat: 'Mobilisation' as const, mode: 'time' as const, amount: 20, side: true, rounds: 2, rest: 10, how: 'langsam', note: 'links zuerst', at: 1 }
  it('übernimmt Durchgänge, Pause, Seiten und Notiz', () => { const s = stepOf({ ...m, area: '', own: true }, 's'); expect(s).toMatchObject({ rounds: 2, rest: 10, side: true, note: 'links zuerst', sec: 20 }); expect(expand([s]).map(i => i.rest ? 'P' : i.side)).toEqual(['links', 'rechts', 'P', 'links', 'rechts']) })
  it('Löschen auf einem Gerät gewinnt gegen den alten Stand auf dem anderen', () => { expect(mergeMoves([{ ...m, gone: true, at: 9 }], [m])[0].gone).toBe(true); expect(mergeMoves([m], [{ ...m, id: 'f' }])).toHaveLength(2) })
})
