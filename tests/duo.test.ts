/// <reference types="node" />
// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { STUB } from '../src/lib/duostub'

const J = '00000000-0000-0000-0000-00000000000a'; const T = '00000000-0000-0000-0000-00000000000b'; const X = '00000000-0000-0000-0000-00000000000c'
let pg: PGlite
beforeAll(async () => { pg = new PGlite(); await pg.exec(STUB); for (const f of readdirSync('supabase/migrations').sort()) await pg.exec(readFileSync(`supabase/migrations/${f}`, 'utf8')) })
const as = async <R>(uid: string | null, sql: string, p: unknown[] = []): Promise<R[]> => pg.transaction(async tx => { await tx.query(`select set_config('app.uid', $1, true)`, [uid ?? '']); await tx.exec(`set local role ${uid ? 'authenticated' : 'anon'}`); return (await tx.query<R>(sql, p)).rows }) as Promise<R[]>
/* eslint-disable @typescript-eslint/no-explicit-any */
const rpc = async (uid: string, fn: string, a: Record<string, unknown> = {}): Promise<any> => { const k = Object.keys(a); return (await as<{ r: any }>(uid, `select public.${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as r`, k.map(x => (a[x] && typeof a[x] === 'object' ? JSON.stringify(a[x]) : a[x]))))[0].r }
const H = 36e5; const D = 24 * H; const now = () => Date.now()
const push = (uid: string, tbl: string, id: string, data: unknown) => rpc(uid, 'push_records', { rows: [{ tbl, id, data, deleted: false, client_at: now() }] })
let n = 0
const train = (uid: string, at: number, sets: [string, number, number][] = [['bank', 60, 8]]) => { const id = `s${++n}`; return push(uid, 'sessions', id, { id, status: 'done', sport: 'strength', name: 'Push', startedAt: at, endedAt: at + H, duration: 3600, exercises: sets.map(([ex, weight, reps]) => ({ exerciseId: ex, name: ex, kind: 'weight', unilateral: false, sets: [{ type: 'A', done: true, weight, reps, doneAt: at + 60e3 }] })) }) }
const all = { sessions: true, volume: true, records: true, weights: true }
async function duo() { await rpc(J, 'social_profile', { p: { name: 'Judith', share: all } }); await rpc(T, 'social_profile', { p: { name: 'Tobias', share: all } }); const c = (await rpc(J, 'duo_invite')).invite.code; await rpc(T, 'social_claim', { p_code: c }); await rpc(J, 'duo_confirm', { p_yes: true }); return (await rpc(J, 'social_tick')).duo.id as string }
const uuid = () => crypto.randomUUID()
const note = (from: string, cond: unknown, o: Record<string, unknown> = {}) => { const id = uuid(); return rpc(from, 'note_save', { p: { id, kind: 'text', body: { text: 'streng geheim' }, cond, vis: 'sealed', ...o } }).then(() => id) }
const back = (id: string, ms: number) => pg.query('update soc.notes set created_at = created_at - make_interval(secs => $2) where id = $1', [id, ms / 1000])
beforeEach(async () => { await pg.exec(`truncate auth.users cascade; truncate storage.objects; insert into auth.users values ('${J}'),('${T}'),('${X}')`) })

describe('Duo', () => {
  it('verbindet erst nach Bestätigung beider Seiten, dritte Personen sehen nichts', async () => {
    await rpc(J, 'social_profile', { p: { name: 'Judith' } }); await rpc(T, 'social_profile', { p: { name: 'Tobias' } }); await rpc(X, 'social_profile', { p: { name: 'Fremd' } })
    const c = (await rpc(J, 'duo_invite')).invite.code as string; expect(c).toMatch(/^[A-Z2-9]{8}$/); expect((await rpc(J, 'social_claim', { p_code: c })).error).toMatch(/eigener/); const w = await rpc(T, 'social_claim', { p_code: `${c.slice(0, 4)}-${c.slice(4).toLowerCase()}` }); expect(w.waiting.name).toBe('Judith'); expect(w.duo).toBeUndefined()
    expect((await rpc(X, 'social_claim', { p_code: c })).error).toMatch(/gilt nicht/); expect((await rpc(J, 'social_tick')).invite.claimed.name).toBe('Tobias'); const s = await rpc(J, 'duo_confirm', { p_yes: true }); expect(s.duo.other.name).toBe('Tobias'); expect((await rpc(X, 'social_tick')).duo).toBeUndefined()
  })
  it('zeigt ohne Freigabe keine Zahlen, trennt und blockiert', async () => {
    await duo(); await train(T, now() + 1000 - H * 0); await rpc(T, 'social_profile', { p: { share: { sessions: false, volume: false, records: false } } }); let s = await rpc(J, 'social_tick'); expect(s.duo.theirs).toEqual({ sessions: null, sec: null, volume: null, records: null }); expect(s.duo.milestones).toBeNull(); expect(JSON.stringify(s)).not.toContain('bank')
    await expect(rpc(J, 'goal_save', { p: { kind: 'sessions', target: 5 } })).rejects.toThrow(/beide eure Trainings/)
    s = await rpc(J, 'duo_end', { p_block: true }); expect(s.duo).toBeUndefined(); expect(s.blocks[0].name).toBe('Tobias'); const c = (await rpc(J, 'duo_invite')).invite.code; expect((await rpc(T, 'social_claim', { p_code: c })).error).toBeTruthy()
  })
  it('zählt Ziele getrennt und gemeinsam, ohne Doppelte beim erneuten Abgleich', async () => {
    await duo(); await rpc(J, 'goal_save', { p: { kind: 'volume', target: 1000, from: new Date(now() - D).toISOString() } }); await train(J, now()); await train(T, now(), [['bank', 80, 8]]); await rpc(J, 'social_tick'); const s = await rpc(T, 'social_tick'); expect(s.duo.goals[0]).toMatchObject({ mine: 640, theirs: 480, sum: 1120 }); expect(s.duo.goals[0].done).toBeTruthy()
  })
  it('gemeinsames Training: Stand, Gewichte nur mit Freigabe, zählt erst wenn beide fertig sind', async () => {
    await duo(); await rpc(J, 'social_profile', { p: { share: { weights: false } } }); const l = (await rpc(J, 'live_start', { p: { name: 'Push', alternate: true, plan: [{ exerciseId: 'bank' }], session: 'a1' } })).live; expect((await rpc(T, 'social_tick')).duo.live).toMatchObject({ status: 'invited', host: false }); await rpc(T, 'live_join', { p_id: l, p_session: 'b1' })
    await rpc(J, 'live_put', { p_id: l, p_data: { ex: [{ id: 'bank', done: 1, last: '60 kg × 8' }], now: 'bank' } }); const seen = await rpc(T, 'live_put', { p_id: l, p_data: { ex: [{ id: 'bank', done: 1, last: '80 kg × 8' }] } }); expect(seen.theirs.data.ex[0]).toEqual({ id: 'bank', done: 1 }); expect((await rpc(J, 'live_put', { p_id: l, p_data: null })).theirs.data.ex[0].last).toBe('80 kg × 8'); expect(await rpc(X, 'live_put', { p_id: l, p_data: {} })).toBeNull()
    const sum = { sec: 3600, sets: 12, volume: 5000 }; expect((await rpc(J, 'live_finish', { p_id: l, p_session: 'a1', p_summary: sum })).duo.joint.n).toBe(0); await rpc(T, 'live_finish', { p_id: l, p_session: 'b1', p_summary: sum }); const s = await rpc(T, 'live_finish', { p_id: l, p_session: 'b1', p_summary: { ...sum, volume: 9e9 } }); expect(s.duo.joint).toEqual({ n: 1, sec: 3600, volume: 10000 }); expect(s.duo.past[0].theirs.summary.sets).toBe(12)
  })
})
describe('FOR YOU.', () => {
  it('Überraschung ist unsichtbar, Versiegeltes ohne Inhalt, direkter Zugriff gesperrt', async () => {
    await duo(); await note(T, { t: 'weight', ex: 'bank', name: 'Bankdrücken', kg: 80 }, { vis: 'surprise' }); const b = await note(T, { t: 'weight', ex: 'bank', name: 'Bankdrücken', kg: 80 }); await note(T, { t: 'next' }, { hide: true }); await train(J, now() - 5 * D, [['bank', 70, 5]])
    const s = await rpc(J, 'social_tick'); expect(s.notes).toHaveLength(2); expect(JSON.stringify(s)).not.toContain('geheim'); expect(s.notes.find((x: any) => x.id === b)).toMatchObject({ progress: { v: 70, of: 80 } }); expect(s.notes.find((x: any) => x.id !== b).cond).toBeUndefined(); expect(s.notes.every((x: any) => !('kind' in x))).toBe(true)
    await expect(as(J, 'select * from soc.notes')).rejects.toThrow(/permission denied/); await expect(as(null, 'select public.social_tick()')).rejects.toThrow(/permission denied/); await expect(as(J, "select soc.state('" + T + "')")).rejects.toThrow(/permission denied/)
    await rpc(J, 'note_open', { p_id: b }); expect((await rpc(J, 'social_tick')).notes.find((x: any) => x.id === b).opened).toBeNull()
  })
  it('schaltet am Gewicht genau einmal frei, alte Sätze zählen nicht', async () => {
    await duo(); await train(J, now() - 9 * D, [['bank', 85, 3]]); const id = await note(T, { t: 'weight', ex: 'bank', kg: 80 }, { vis: 'surprise' }); expect((await rpc(J, 'social_tick')).notes).toEqual([]); await train(J, now() + 1000, [['bank', 77.5, 5]]); expect((await rpc(J, 'social_tick')).notes).toEqual([]); await train(J, now() + 2000, [['bank', 80, 1]])
    const a = (await rpc(J, 'social_tick')).notes[0]; expect(a).toMatchObject({ id, body: { text: 'streng geheim' }, reached: { kg: 80 } }); const b = (await rpc(J, 'social_tick')).notes[0]; expect(b.unlocked).toBe(a.unlocked); await expect(rpc(T, 'note_save', { p: { id, kind: 'text', body: { text: 'neu' }, cond: { t: 'next' }, vis: 'sealed' } })).rejects.toThrow(/nicht mehr ändern/)
  })
  it('Medien sind erst nach der Freischaltung lesbar', async () => {
    await duo(); const id = uuid(); const path = `${T}/${id}/v.mp4`; await as(T, `insert into storage.objects (bucket_id, name, metadata) values ('for-you', $1, '{"size": 1000}')`, [path]); await expect(as(J, `insert into storage.objects (bucket_id, name) values ('for-you', $1)`, [`${T}/x/y`])).rejects.toThrow(/row-level/)
    await rpc(T, 'note_save', { p: { id, kind: 'video', body: {}, media: path, cond: { t: 'next' }, vis: 'surprise' } }); const read = (u: string) => as(u, 'select name from storage.objects'); expect(await read(J)).toEqual([]); await train(J, now() + 500); await rpc(J, 'social_tick'); expect(await read(J)).toHaveLength(1); expect(await read(X)).toEqual([]); await as(J, 'delete from storage.objects'); expect(await read(T)).toHaveLength(1)
    await note(T, { t: 'date', date: 'Unsinn' }); await note(T, { t: 'count', n: 1.5 }); expect((await rpc(J, 'social_tick')).notes.length).toBeGreaterThan(1)
    await expect(rpc(T, 'note_save', { p: { id: uuid(), kind: 'photo', body: {}, media: `${T}/a/b.jpg`, cond: { t: 'next' }, vis: 'sealed' } })).rejects.toThrow(/Datei fehlt/)
  })
  it('weitere Bedingungen', async () => {
    const d = await duo(); await train(J, now() - 30 * D); const open = async (id: string) => !!(await rpc(J, 'social_tick')).notes.find((x: any) => x.id === id)?.unlocked
    const reps = await note(T, { t: 'reps', ex: 'bank', reps: 12, kg: 60 }); const rec = await note(T, { t: 'record' }); const cb = await note(T, { t: 'comeback', days: 14 }); const cnt = await note(T, { t: 'count', n: 3 }); const nx = await note(T, { t: 'next' }); const day = await note(T, { t: 'date', date: new Date(now() + 2 * D).toISOString().slice(0, 10) }); const old = await note(T, { t: 'birthday', date: new Date(now() - D).toISOString().slice(0, 10) }); const ann = await note(T, { t: 'anniversary' }); const jt = await note(T, { t: 'joint' }); const aw = await note(T, { t: 'award' })
    expect(await open(old)).toBe(true); expect(await open(nx)).toBe(false); await train(J, now() + 500, [['bank', 60, 11]]); expect([await open(nx), await open(cb), await open(reps), await open(rec), await open(cnt)]).toEqual([true, true, false, false, false]); await train(J, now() + 900, [['bank', 62.5, 12]]); expect([await open(reps), await open(rec), await open(cnt), await open(day), await open(ann), await open(jt), await open(aw)]).toEqual([true, true, true, false, false, false, false])
    await push(J, 'awards', 'aw', { id: 'aw', name: '100 kg', date: now() + 1000, benchmarkId: 'b1' }); expect(await open(aw)).toBe(true); const l = (await rpc(T, 'live_start', { p: { name: 'X' } })).live; await rpc(J, 'live_join', { p_id: l, p_session: 's' }); for (const u of [J, T]) await rpc(u, 'live_finish', { p_id: l, p_session: 's', p_summary: { sec: 1, sets: 1 } }); expect(await open(jt)).toBe(true)
    await rpc(T, 'goal_save', { p: { kind: 'joint', target: 2 } }); const g = (await rpc(T, 'social_tick')).duo.goals[0].id; const gn = await note(T, { t: 'goal', goal: g }); expect(await open(gn)).toBe(false); await pg.query('update soc.duos set since = now() - interval \'2 years\' where id = $1', [d]); await rpc(T, 'note_delete', { p_id: day }); expect((await rpc(J, 'social_tick')).notes.some((x: any) => x.id === day)).toBe(false); await rpc(J, 'duo_end'); expect((await rpc(T, 'social_tick')).notes.every((x: any) => x.unlocked)).toBe(true)
  })
})
describe('Battle', () => {
  const day = (o = 0) => new Date(now() + o * D).toISOString().slice(0, 10)
  const make = async (p: Record<string, unknown> = {}) => { await rpc(J, 'social_profile', { p: { name: 'Judith' } }); await rpc(T, 'social_profile', { p: { name: 'Tobias' } }); const s = await rpc(J, 'battle_create', { p: { name: 'Dezember', days: 14, startOn: day(), cats: ['plan', 'power', 'records', 'streak'], stake: 'Verlierer zahlt Sushi', ...p } }); return { id: s.battle as string, code: s.battles[0].code as string } }
  const shift = (id: string, d: number) => pg.query(`update soc.battles set start_at = start_at - make_interval(days => $2), end_at = end_at - make_interval(days => $2) where id = $1`, [id, d])
  it('ohne Duo über Code, Regeln stehen nach der Annahme fest', async () => {
    const b = await make({ cats: ['plan', 'goal'], goal: { type: 'sessions', target: 4 } }); const c = await rpc(T, 'social_claim', { p_code: b.code }); expect(c.battle).toBe(b.id); expect(c.battles[0]).toMatchObject({ status: 'asked', stake: 'Verlierer zahlt Sushi', otherGoal: { target: 4 } }); await expect(rpc(T, 'battle_accept', { p_id: b.id, p_yes: true })).rejects.toThrow(/persönliches Ziel/); await expect(rpc(X, 'battle_accept', { p_id: b.id, p_yes: true })).rejects.toThrow()
    const s = await rpc(T, 'battle_accept', { p_id: b.id, p_yes: true, p_goal: { type: 'sessions', target: 3 } }); expect(s.battles[0].status).toBe('active'); expect(s.duo).toBeUndefined(); await expect(rpc(T, 'battle_accept', { p_id: b.id, p_yes: true })).rejects.toThrow()
  })
  it('bevorzugt nicht die stärkere Person, bestraft Ruhetage nicht und belohnt kein Übertraining', async () => {
    const b = await make(); for (const [u, k] of [[J, 40], [T, 120]] as const) { await push(u, 'settings', 'main', { id: 'main', daysPerWeek: 3 }); await train(u, now() - 40 * D, [['bank', k, 5], ['knie', k * 1.2, 5]]) }
    await rpc(T, 'social_claim', { p_code: b.code }); await rpc(T, 'battle_accept', { p_id: b.id, p_yes: true }); await shift(b.id, 14); const t0 = now() - 14 * D
    // Judith: genau nach Plan, 5 % stärker. Tobias: jeden Tag, aber ohne Steigerung.
    for (const d of [0, 2, 4, 7, 9, 11]) await train(J, t0 + d * D + H * 2, [['bank', d > 8 ? 42.5 : 40, 5], ['knie', d > 8 ? 52.5 : 48, 5]]); for (let d = 0; d < 14; d++) await train(T, t0 + d * D + H * 2, [['bank', 120, 5]])
    await rpc(J, 'social_tick'); const s = await rpc(T, 'social_tick'); const x = s.battles[0]; expect(x.status).toBe('done'); expect(x.my.cats.plan).toEqual({ p: 100, have: 6, want: 6 }); expect(x.their.cats.plan.p).toBe(100); expect(x.their.cats.streak.p).toBe(100); expect(x.my.cats.power.p).toBe(0); expect(x.their.cats.power.p).toBe(100); expect(x.their.cats.records.have).toBe(2); expect(x.won).toBe('lose')
    await train(T, t0 + D, [['bank', 200, 5]]); expect((await rpc(T, 'social_tick')).battles[0].my.total).toBe(x.my.total)
  })
  it('Nachrichten je nach Ausgang, zur Halbzeit und beim Zwischenziel', async () => {
    const b = await make({ cats: ['plan'] }); await rpc(T, 'social_claim', { p_code: b.code }); await rpc(T, 'battle_accept', { p_id: b.id, p_yes: true }); const N: Record<string, string> = {}; for (const c of ['win', 'lose', 'draw', 'any', 'half']) N[c] = await note(T, { t: c }, { battle: b.id }); N.points = await note(T, { t: 'points', n: 30 }, { battle: b.id }); await expect(note(T, { t: 'next' }, { battle: b.id })).rejects.toThrow(/passt nicht/)
    const un = async () => { const l = (await rpc(J, 'social_tick')).notes; return Object.keys(N).filter(k => l.find((x: any) => x.id === N[k])?.unlocked) }; expect(await un()).toEqual([]); await shift(b.id, 8); expect(await un()).toEqual(['half']); for (let i = 1; i < 6; i += 2) await train(J, now() - i * D); expect(await un()).toEqual(['half', 'points']); await pg.query(`update soc.people set seen_at = now() - interval '1 day' where user_id = '${T}'`); await shift(b.id, 6); expect(await un()).toEqual(['half', 'points'])
    await rpc(T, 'social_tick'); expect(await un()).toEqual(['win', 'any', 'half', 'points']); const s = await rpc(J, 'social_tick'); expect(s.battles[0].won).toBe('win'); const r = await rpc(J, 'battle_create', { p: { name: 'Revanche', days: 7, startOn: day(), cats: ['plan'], with: T, rematch: b.id } }); expect(r.battles[0]).toMatchObject({ status: 'asked', rematch: b.id }); expect(await back(N.win, 0)).toBeTruthy()
  })
  it('abbrechen und zurückziehen', async () => { const b = await make(); await rpc(J, 'battle_cancel', { p_id: b.id }); expect((await rpc(T, 'social_claim', { p_code: b.code })).error).toBeTruthy(); const c = await make(); await rpc(T, 'social_claim', { p_code: c.code }); await expect(rpc(X, 'battle_cancel', { p_id: c.id })).resolves.toBeNull; await rpc(T, 'battle_accept', { p_id: c.id, p_yes: true }); await note(T, { t: 'win' }, { battle: c.id }); await rpc(T, 'battle_cancel', { p_id: c.id }); const s = await rpc(J, 'social_tick'); expect(s.battles).toEqual([]); expect(s.notes).toEqual([]); expect((await pg.query('select 1 from soc.notes')).rows).toEqual([]) })
  it('bleibt auch mit vielen Trainings schnell', async () => {
    await duo(); const rows = Array.from({ length: 420 }, (_, i) => ({ tbl: 'sessions', id: `m${i}`, deleted: false, client_at: now(), data: { id: `m${i}`, status: 'done', sport: 'strength', startedAt: now() - i * 1.5 * D, endedAt: now() - i * 1.5 * D + H, duration: 3600, exercises: Array.from({ length: 7 }, (_, e) => ({ exerciseId: `e${(i + e) % 20}`, name: 'x', kind: 'weight', sets: Array.from({ length: 4 }, () => ({ type: 'A', done: true, weight: 50 + e, reps: 8, doneAt: now() - i * 1.5 * D })) })) } })); for (const u of [J, T]) await rpc(u, 'push_records', { rows })
    for (const c of [{ t: 'weight', ex: 'e1', kg: 500 }, { t: 'record', ex: 'e9' }, { t: 'comeback', days: 90 }, { t: 'count', n: 900 }]) await note(T, c); await rpc(J, 'goal_save', { p: { kind: 'volume', target: 9e7 } }); const b = await rpc(J, 'battle_create', { p: { name: 'x', days: 30, startOn: day(), cats: ['plan', 'power', 'records', 'streak'], with: T } }); await rpc(T, 'battle_accept', { p_id: b.battle, p_yes: true }); const t = performance.now(); await rpc(J, 'social_tick'); const ms = performance.now() - t; console.log('Abgleich mit 840 Trainings:', Math.round(ms), 'ms'); expect(ms).toBeLessThan(4000)
  }, 30000)
  it('ohne Training gibt es keine Punkte', async () => { const b = await make({ days: 7 }); await rpc(T, 'social_claim', { p_code: b.code }); await rpc(T, 'battle_accept', { p_id: b.id, p_yes: true }); await shift(b.id, 7); await rpc(J, 'social_tick'); expect((await rpc(T, 'social_tick')).battles[0].my.total).toBe(0) })
  it('beendet auch, wenn eine Seite sich nicht meldet, aber erst nach zwei Tagen', async () => {
    const b = await make({ cats: ['plan'], days: 7 }); await rpc(T, 'social_claim', { p_code: b.code }); await rpc(T, 'battle_accept', { p_id: b.id, p_yes: true }); await shift(b.id, 8); await pg.query(`update soc.people set seen_at = now() - interval '9 days' where user_id = '${T}'`); expect((await rpc(J, 'social_tick')).battles[0].status).toBe('active'); await shift(b.id, 2); expect((await rpc(J, 'social_tick')).battles[0]).toMatchObject({ status: 'done', won: 'draw' })
  })
})
it('Konto löschen und Funktionen verlassen räumt alles auf', async () => { await duo(); await note(T, { t: 'next' }); await rpc(T, 'social_leave'); expect((await rpc(J, 'social_tick')).duo).toBeUndefined(); await duo(); await pg.query('delete from auth.users where id = $1', [T]); for (const t of ['duos', 'notes', 'live_parts']) expect((await pg.query(`select 1 from soc.${t}`)).rows).toEqual([]) })
