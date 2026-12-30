import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createBand, type Sim } from '../band/simulator/device.js'
import { active } from '../src/lib/active'
import { db } from '../src/lib/db'
import type { Data } from '../src/lib/data'
import type { Session, Settings } from '../src/lib/types'

/* Weg eines echten Armbands: Die Funkstrecke ist nachgestellt, alles davor und danach ist der Code der App. */
const air = vi.hoisted(() => ({ dev: null as unknown, drop: () => {} }))
vi.mock('../band/link/bluetooth.js', () => ({ supported: () => true, choose: async () => ({ id: 'dev1', name: 'ROEK Band' }), known: async () => [{ id: 'dev1', name: 'ROEK Band' }], open: async (_: unknown, o: { onText: (s: string) => void; onClose: () => void }) => { const s = air.dev as Sim & { to: (x: string) => void }; s.to = o.onText; s.connect(); air.drop = () => { s.disconnect(); o.onClose() }; return { write: async (x: string) => { s.rx(x) }, close: air.drop } } }))
const S = await import('../src/band/store'); const mem: Record<string, string> = {}
const make = () => { const s = createBand({ quick: true, store: mem, onSave: x => { for (const k in mem) delete mem[k]; Object.assign(mem, x) }, onText: x => { (air.dev as { to: (x: string) => void }).to(x) } }); air.dev = s; return s }
const w = (ms = 600) => vi.advanceTimersByTimeAsync(ms); const settings = { autoRest: true, unit: 'kg', rest: { A: 90, W: 60, D: 0, F: 120, B: 90 } } as unknown as Settings
const train = (): Session => ({ id: 'aaaa-bbbb-cccc', name: 'Push', sport: 'strength', status: 'active', source: 'app', startedAt: Date.now(), endedAt: null, duration: 0, pausedMs: 0, pausedAt: null, rest: null, focus: 'e1', exercises: [{ id: 'e1', exerciseId: 'x1', name: 'Bankdrücken', kind: 'weight', superset: null, rest: 90, sets: [{ id: 's1', type: 'A', weight: 80, reps: 8, done: false }, { id: 's2', type: 'A', weight: 80, reps: 8, done: false }, { id: 's3', type: 'A', weight: null, reps: null, done: false }] }] }) as unknown as Session

beforeEach(() => vi.useFakeTimers({ now: new Date('2026-12-29T10:00:00'), toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })); afterEach(() => vi.useRealTimers())
it('koppeln, abgleichen, trainieren, Verbindung verlieren, nachmelden, zuordnen, entkoppeln', async () => {
  const s = make(); S.setData({ settings, exercises: new Map(), sessions: [] } as unknown as Data); const stop = S.watch()
  await S.connect(); await w(); expect(S.band.get().phase).toBe('code'); await Promise.all([S.pair(String(s.app.dbg().pair)), w(6500)]); expect(S.band.get()).toMatchObject({ phase: 'on', demo: false }); expect(S.saved.get().key).toMatch(/^[0-9a-f]{16}$/)
  await w(3000); const b = await db.body.toArray(); expect(b.length).toBeGreaterThan(10); expect(b.every(x => x.src === 'band')).toBe(true); expect((await db.meta.get('last:band'))?.value).toBeTruthy()
  const press = async () => { s.press(); await w(900); s.release(); await w(300) }
  await active.start(train()); await w(1500); const W = () => s.app.dbg().W; expect(W()).toMatchObject({ i: 0, n: 3 })
  active.complete('e1', 's1', { settings, ex: undefined as never, ref: 0, ghost: null as never }); await w(300); expect(W().i).toBe(1); const r = active.get()!.rest!; expect(Math.abs(s.app.dbg().rest.e - r.endsAt)).toBeLessThan(50)
  active.restSkip(); await w(1200); expect(s.app.dbg().rest).toBeNull()
  // Ohne Handy weiter, danach nachmelden
  air.drop(); await w(200); expect(S.band.get().phase).toBe('off'); if (!s.app.dbg().on) await press(); await press(); const at = Date.now(); expect(W().i).toBe(2); await w(20000); expect(active.get()!.exercises[0].sets[1].done).toBe(false)
  await S.reconnect(); await w(1500); expect(S.band.get().phase).toBe('on'); const x = active.get()!.exercises[0].sets[1]; expect(x.done).toBe(true); expect(Math.abs(x.doneAt! - at)).toBeLessThan(2500)
  // Dritter Satz ohne Werte: nichts wird erfunden
  await w(95000); if (!s.app.dbg().on) await press(); await press(); await w(1500); expect(active.get()!.exercises[0].sets[2].done).toBe(false); expect(W().i).toBe(2)
  s.demo.pulse = 128; await w(240000)
  const f = active.get()!; await active.discard?.(); await db.sessions.put({ ...f, status: 'done', endedAt: Date.now(), duration: (Date.now() - f.startedAt) / 1000 }); await w(6000); await S.matchFree(); await w(100)
  const d = (await db.sessions.get(f.id))!; expect(d.watch).toMatchObject({ source: 'band' }); expect(Math.abs(d.watch!.maxHr! - 128)).toBeLessThanOrEqual(3); expect(S.saved.get().free).toEqual([]); expect(mem.wl ?? '[]').toBe('[]')
  let gone = false; void S.wipeBand().then(() => { gone = true }); for (let i = 0; i < 400 && !gone; i++) { await w(50); await new Promise(r => setImmediate(r)) } expect(gone).toBe(true); expect((await db.body.toArray()).length).toBe(0); expect((await db.sessions.get(f.id))!.watch).toBeNull(); expect(S.saved.get().key).toBeNull(); expect(s.app.dbg().cfg.key).toBeNull(); stop(); s.stop()
})
