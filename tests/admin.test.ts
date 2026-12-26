/// <reference types="node" />
// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { STUB } from '../src/lib/duostub'

/* eslint-disable @typescript-eslint/no-explicit-any */
const O = '00000000-0000-0000-0000-00000000000a'; const A = '00000000-0000-0000-0000-00000000000b'; const S = '00000000-0000-0000-0000-00000000000c'; const V = '00000000-0000-0000-0000-00000000000d'; const N = '00000000-0000-0000-0000-00000000000e'
let pg: PGlite
beforeAll(async () => { pg = new PGlite(); await pg.exec(STUB); for (const f of readdirSync('supabase/migrations').sort()) await pg.exec(readFileSync(`supabase/migrations/${f}`, 'utf8')) })
const ser = (x: unknown) => (x && typeof x === 'object' ? JSON.stringify(x) : x)
const as = async (role: string, uid: string | null, fn: string, a: Record<string, unknown> = {}, ip = '1.1.1.1'): Promise<any> => pg.transaction(async t => { await t.query(`select set_config('app.uid', $1, true), set_config('request.headers', $2, true)`, [uid ?? '', JSON.stringify({ 'x-forwarded-for': ip })]); await t.exec(`set local role ${role}`); const k = Object.keys(a); return ((await t.query<any>(`select public.${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as r`, k.map(x => ser(a[x])))).rows[0] as any).r })
const call = (who: string, action: string, p: Record<string, unknown> = {}) => as('service_role', null, 'admin_call', { p_actor: who, p_action: action, p })
const start = (uid: string | null, p: Record<string, unknown> = {}) => as(uid ? 'authenticated' : 'anon', uid, 'app_start', { p: { v: '2.4.1', ...p } })
const q = async (s: string, p: unknown[] = []) => (await pg.query<any>(s, p)).rows
const uuid = () => crypto.randomUUID()
const ev = (n: string, at = Date.now(), p = {}) => ({ id: uuid(), n, at: new Date(at).toISOString(), ld: new Date(at).toISOString().slice(0, 10), lh: 9, v: '2.4.1', p })
const send = (dev: string, events: unknown[], o: Record<string, unknown> = {}) => as('anon', null, 'app_events', { p: { stats: true, dev: { id: dev, v: '2.4.1', pwa: true, dev: 'phone', os: 'iOS', browser: 'Safari' }, events, ...o } })
const fb = (o: Record<string, unknown> = {}, user: string | null = null, ip = 'x') => { const id = uuid(); return as('service_role', null, 'feedback_add', { p: { id, key: uuid(), kind: 'bug', title: 'Timer', body: 'Er bleibt stehen', ...o }, p_user: user, p_ip: ip }).then(() => id) }
beforeEach(async () => {
  await pg.exec(`truncate auth.users cascade; truncate adm.rate, adm.devices cascade; truncate adm.errors, adm.audit, adm.feedback, adm.messages, adm.content, adm.content_log cascade; update adm.flags set on_ = true, mode = case when key = 'beta' then 'beta' else 'all' end, users = '{}', pct = 100; update adm.conf set value = '0' where id = 'content'; update adm.conf set value = '{"on":false,"text":""}' where id = 'maintenance'`)
  await pg.exec(`insert into auth.users (id, email) values ('${O}', 'owner@x.at'), ('${A}', 'admin@x.at'), ('${S}', 'support@x.at'), ('${V}', 'viewer@x.at'), ('${N}', 'nutzer@x.at')`)
  await q(`select adm.make_owner('Owner@x.at')`); await call(O, 'user.role', { id: A, role: 'admin' }); await call(O, 'user.role', { id: S, role: 'support' }); await call(O, 'user.role', { id: V, role: 'viewer' })
})

const ALL = ['me', 'overview', 'analytics', 'system', 'flags', 'content', 'content.log', 'users', 'user', 'feedback', 'feedback.get', 'feedback.set', 'feedback.note', 'feedback.reply', 'feedback.merge', 'messages', 'message.count', 'user.beta', 'user.ban', 'user.unban', 'user.reset', 'feedback.delete', 'message.save', 'message.publish', 'message.end', 'message.delete', 'flag.save', 'maintenance', 'content.save', 'content.publish', 'content.withdraw', 'audit', 'user.delete', 'user.link', 'user.role', 'retention', 'failed']
describe('Zugriff', () => {
  it('ein gewöhnlicher Nutzer kommt mit keiner Aktion durch', async () => { for (const a of ALL) await expect(call(N, a, { id: N }), a).rejects.toThrow('Kein Zugriff') })
  it('Browser erreichen weder Tabellen noch Verwaltungsfunktionen', async () => {
    for (const r of ['anon', 'authenticated']) {
      for (const [f, a] of [['admin_call', { p_actor: O, p_action: 'users', p: {} }], ['feedback_add', { p: {}, p_user: null, p_ip: '' }], ['admin_open', { p_ip: '' }], ['admin_denied', { p_ip: '' }], ['flag_on', { p_key: 'duo', p_user: null }]] as [string, Record<string, unknown>][]) await expect(as(r, r === 'anon' ? null : O, f, a), f).rejects.toThrow(/permission denied/)
      for (const t of (await q(`select tablename from pg_tables where schemaname = 'adm'`)).map(x => x.tablename)) await expect(pg.transaction(async x => { await x.exec(`set local role ${r}`); await x.query(`select * from adm.${t}`) }), t).rejects.toThrow(/permission denied/)
      await expect(pg.transaction(async x => { await x.exec(`set local role ${r}`); await x.query(`select adm.make_owner('nutzer@x.at')`) })).rejects.toThrow(/permission denied/)
    }
  })
  it('jede Rolle darf nur, was ihr zusteht', async () => {
    await expect(call(V, 'users')).rejects.toThrow('reicht deine Rolle nicht'); await expect(call(V, 'flag.save', {})).rejects.toThrow('Rolle'); expect((await call(V, 'overview', {})).users).toBe(5)
    expect((await call(S, 'users')).n).toBe(5); await expect(call(S, 'user.ban', { id: N })).rejects.toThrow('Rolle'); await expect(call(S, 'message.publish', {})).rejects.toThrow('Rolle'); await expect(call(A, 'user.role', { id: N, role: 'admin' })).rejects.toThrow('Rolle'); await expect(call(A, 'user.delete', { id: N, confirm: 'nutzer@x.at' })).rejects.toThrow('Rolle')
  })
  it('Eigentümer: nur einmal einrichtbar, neue Konten bekommen nichts, Rolle nicht übertragbar', async () => {
    await expect(q(`select adm.make_owner('nutzer@x.at')`)).rejects.toThrow('bereits einen Eigentümer'); await expect(call(O, 'user.role', { id: N, role: 'owner' })).rejects.toThrow('nicht vergeben'); await expect(call(O, 'user.role', { id: O, role: null })).rejects.toThrow(); expect((await q(`select count(*)::int as n from adm.roles where user_id = '${N}'`))[0].n).toBe(0)
  })
  it('höhere Rollen sind geschützt, Löschen verlangt die richtige Adresse', async () => {
    await expect(call(A, 'user.ban', { id: O })).rejects.toThrow('höhere Rolle'); await expect(call(O, 'user.delete', { id: O, confirm: 'owner@x.at' })).rejects.toThrow('eigene Konto'); await expect(call(O, 'user.delete', { id: N, confirm: 'falsch' })).rejects.toThrow('stimmt nicht'); expect((await call(O, 'user.delete', { id: N, confirm: 'nutzer@x.at' })).mail).toBe('nutzer@x.at')
  })
  it('jede Änderung steht im Protokoll, und das lässt sich nicht verändern', async () => {
    await call(A, 'user.beta', { id: N, on: true }); const l = (await call(A, 'audit')).rows; expect(l[0]).toMatchObject({ action: 'user.beta', actor_mail: 'admin@x.at', target: N, detail: { on: true } })
    await expect(q(`update adm.audit set action = 'x'`)).rejects.toThrow('unveränderlich'); await expect(q('delete from adm.audit')).rejects.toThrow('unveränderlich')
  })
  it('sperrt nach zu vielen abgewiesenen Zugriffen und zu schnellen Aufrufen', async () => {
    for (let i = 0; i < 20; i++) await as('service_role', null, 'admin_denied', { p_ip: 'boese' }); expect(await as('service_role', null, 'admin_open', { p_ip: 'boese' })).toBe(false); expect(await as('service_role', null, 'admin_open', { p_ip: 'gut' })).toBe(true)
    await q(`insert into adm.rate (k) select 'admin:${V}' from generate_series(1, 240)`); await expect(call(V, 'overview')).rejects.toThrow('Zu viele')
  })
  it('Nutzerliste sucht, sortiert, filtert und enthält keine privaten Inhalte', async () => {
    await q(`insert into public.records (user_id, tbl, id, data, client_at) values ('${N}', 'settings', 'main', '{"name":"Nora","height":170}', 1), ('${N}', 'body', 'b1', '{"value":61.5}', 1)`); await call(A, 'user.beta', { id: N, on: true })
    expect((await call(S, 'users', { q: 'nor' })).rows[0].name).toBe('Nora'); expect((await call(S, 'users', { only: 'beta' })).n).toBe(1); expect((await call(S, 'users', { sort: 'mail', dir: 'asc' })).rows.map((x: any) => x.mail)).toEqual(['admin@x.at', 'nutzer@x.at', 'owner@x.at', 'support@x.at', 'viewer@x.at']); expect((await call(S, 'users', { take: 2, skip: 2 })).rows).toHaveLength(2)
    const u = JSON.stringify(await call(S, 'user', { id: N })); expect(u).toContain('Nora'); expect(u).not.toMatch(/61\.5|170|encrypted|password/)
  })
})
describe('Statistik', () => {
  it('nimmt Ereignisse nur mit Zustimmung und jedes nur einmal', async () => {
    const d = uuid(); const e = [ev('app_open'), ev('training_done', Date.now(), { min: 62, sport: 'strength', geheim: 'Bankdrücken 80' })]; expect(await send(d, e)).toBe(2); expect(await send(d, e)).toBe(0); expect(await send(uuid(), [ev('app_open')], { stats: false })).toBe(0); expect(await send(d, [ev('tastatur')])).toBe(0)
    expect((await q('select p from adm.events where name = $1', ['training_done']))[0].p).toEqual({ min: 62, sport: 'strength' }); const o = await call(V, 'overview', { from: new Date(Date.now() - 864e5).toISOString() }); expect(o.dau).toBe(1); expect(o.metrics.done.now).toBe(1); expect(o.metrics.dur.now).toBe(62); expect(o.step).toBe('hour'); expect(o.metrics.dur.prev).toBeNull()
  })
  it('Widerruf löscht alles vom Gerät', async () => { const d = uuid(); await send(d, [ev('app_open')]); await as('anon', null, 'app_forget', { p_dev: d }); expect((await q('select count(*)::int as n from adm.events'))[0].n).toBe(0) })
  it('Wiederkehr, Trichter, Abbruch und Verteilung', async () => {
    const D = 864e5; const [a, b] = [uuid(), uuid()]; await send(a, [ev('onboarding', Date.now() - 5 * D), ev('app_open', Date.now() - 4 * D + 1000), ev('training_start', Date.now() - 4 * D), ev('training_done', Date.now() - 4 * D, { min: 40, sport: 'run' })]); await send(b, [ev('training_start', Date.now() - 5 * D), ev('training_abort', Date.now() - 5 * D)]); await q(`update adm.devices set first_at = now() - interval '5 days 1 minute'`)
    const r = await call(V, 'analytics', { from: new Date(Date.now() - 10 * D).toISOString() }); expect(r.retention['1']).toEqual([2, 1]); expect(r.retention['7']).toEqual([0, 0]); expect(r.funnel).toEqual([2, 2, 2, 1, 0]); expect([r.started, r.done, r.abort]).toEqual([2, 1, 1]); expect(r.dev.os).toEqual({ iOS: 2 }); expect(r.length).toEqual({ '30-44': 1 })
  })
  it('Fehlerberichte werden zusammengezählt, ohne Zustimmung nicht gespeichert', async () => {
    const e = { kind: 'app', msg: 'x is undefined', place: 'App.js:1', v: '2.4.1', c: 2 }; await send(uuid(), [], { errors: [e] }); expect((await q('select count(*)::int as n from adm.errors'))[0].n).toBe(0); await send(uuid(), [], { stats: false, reports: true, errors: [e] }); await send(uuid(), [], { stats: false, reports: true, errors: [e, e] }); expect((await call(V, 'system')).errors[0]).toMatchObject({ n: 6, msg: 'x is undefined' })
  })
})
describe('Feedback und Nachrichten', () => {
  it('nimmt Feedback ohne Konto an, bremst Massen und stellt die Antwort nur dem Absender zu', async () => {
    const key = uuid(); const id = await fb({ key }); for (let i = 0; i < 4; i++) await fb(); await expect(fb()).rejects.toThrow('Zu viele'); const g = await call(S, 'feedback.get', { id }); expect(g.status).toBe('read'); expect(g.key).toBeUndefined()
    await call(S, 'feedback.note', { id, text: 'intern' }); await call(S, 'feedback.reply', { id, text: 'Danke, behoben.' }); await call(S, 'feedback.set', { id, status: 'done', prio: 2, notify: 'Ist erledigt' }); const m = (await start(null, { key })).messages; expect(m.map((x: any) => x.body).sort()).toEqual(['Danke, behoben.', 'Ist erledigt']); expect(JSON.stringify(m)).not.toContain('intern'); expect((await start(null, { key: uuid() })).messages).toEqual([]); expect((await start(N)).messages).toEqual([])
  })
  it('nach dem Löschen eines Kontos bleibt kein Bezug zur Person', async () => { const id = await fb({ contact: 'nutzer@x.at' }, N); await q(`delete from auth.users where id = '${N}'`); expect((await q('select user_id, contact from adm.feedback where id = $1', [id]))[0]).toEqual({ user_id: null, contact: '' }) })
  it('führt Ähnliches zusammen und antwortet allen', async () => { const k = [uuid(), uuid()]; const [a, b] = [await fb({ key: k[0] }), await fb({ key: k[1] }, N)]; await call(S, 'feedback.merge', { id: b, into: a }); expect((await call(S, 'feedback')).rows).toHaveLength(1); expect((await call(S, 'feedback.reply', { id: a, text: 'An beide' })).n).toBe(2); expect((await start(null, { key: k[1] })).messages).toHaveLength(1); expect((await start(N)).messages).toHaveLength(1) })
  it('Nachricht: Entwurf, Empfängerzahl, Bestätigung, Zeitplan, Ablauf, Zielgruppe', async () => {
    const b = { kind: 'info', title: 'Hallo', body: 'Text', audience: { t: 'beta' } }; const { id } = await call(A, 'message.save', b); await call(A, 'user.beta', { id: N, on: true }); expect((await call(A, 'message.count', { id })).n).toBe(1); await expect(call(A, 'message.publish', { id, expect: 5 })).rejects.toThrow('Empfängerzahl'); expect((await start(N)).messages).toEqual([])
    await call(A, 'message.publish', { id, expect: 1 }); expect((await start(N)).messages[0].title).toBe('Hallo'); expect((await start(V)).messages).toEqual([]); expect((await start(null)).messages).toEqual([]); await expect(call(A, 'message.save', { ...b, id })).rejects.toThrow('nicht mehr ändern'); await call(A, 'message.end', { id }); expect((await start(N)).messages).toEqual([])
    const l = await call(A, 'message.save', { ...b, audience: { t: 'all' }, publish_at: new Date(Date.now() + 36e5).toISOString() }); await expect(call(A, 'message.publish', { id: l.id, expect: 5, push: true })).rejects.toThrow('Push'); await call(A, 'message.publish', { id: l.id, expect: 5 }); expect((await start(null)).messages).toEqual([]); await q(`update adm.messages set publish_at = now() - interval '1 minute'`); expect((await start(null)).messages).toHaveLength(1); await q(`update adm.messages set expires_at = now()`); expect((await start(null)).messages).toEqual([])
    const w = await call(A, 'message.save', { ...b, audience: { t: 'versions', versions: ['2.4.1'] } }); await call(A, 'message.publish', { id: w.id, expect: (await call(A, 'message.count', { id: w.id })).n }); expect((await start(null)).messages).toHaveLength(1); expect((await start(null, { v: '2.3.0' })).messages).toHaveLength(0)
  })
  it('Umfrage zählt je Teilnahme einmal', async () => {
    const { id } = await call(A, 'message.save', { kind: 'poll', title: 'Was zuerst?', opts: ['A', 'B', ''], audience: { t: 'all' } }); await call(A, 'message.publish', { id, expect: 5 }); const v = uuid(); const vote = (o: Record<string, unknown>) => as('anon', null, 'app_vote', { p: { id, voter: v, ...o } }); await expect(vote({ choice: [] })).rejects.toThrow('wähle'); await expect(vote({ choice: [0, 1] })).rejects.toThrow('wähle'); await expect(vote({ choice: [7] })).rejects.toThrow('wähle'); await vote({ choice: [0] }); await vote({ choice: [1] }); expect((await call(S, 'messages')).rows[0]).toMatchObject({ votes: 1, result: [0, 1] }); await call(A, 'message.end', { id }); await expect(vote({ choice: [0] })).rejects.toThrow('beendet')
  })
})
describe('Freischaltung und Inhalte', () => {
  const flag = (key: string, o: Record<string, unknown>) => call(A, 'flag.save', { key, on: true, mode: 'all', pct: 100, ...o })
  it('schaltet je Gruppe und auch am Server', async () => {
    expect((await start(null)).flags.duo).toBe(true); await flag('duo', { mode: 'accounts', users: [N] }); expect((await start(N)).flags.duo).toBe(true); expect((await start(V)).flags.duo).toBe(false); expect((await start(null)).flags.duo).toBe(false)
    await flag('scanner', { mode: 'percent', pct: 30 }); expect((await start(null)).flags.scanner).toBe(30); expect(typeof (await start(N)).flags.scanner).toBe('boolean'); await flag('strava', { on: false }); expect((await start(N)).flags.strava).toBe(false); expect(await as('service_role', null, 'flag_on', { p_key: 'signup', p_user: null })).toBe(true); await flag('signup', { on: false }); expect(await as('service_role', null, 'flag_on', { p_key: 'signup', p_user: null })).toBe(false)
    await as('authenticated', V, 'social_profile', { p: { name: 'V' } }); await expect(as('authenticated', V, 'duo_invite')).rejects.toThrow('nicht verfügbar'); await as('authenticated', N, 'social_profile', { p: { name: 'N' } }); expect((await as('authenticated', N, 'duo_invite')).invite.code).toBeTruthy()
    await call(A, 'maintenance', { on: true, text: 'Kurz nicht erreichbar' }); expect((await start(null)).maintenance).toBe('Kurz nicht erreichbar')
  })
  it('Inhalte: Entwurf, Veröffentlichung, Beta, Rücknahme, Versionen', async () => {
    const d = { id: 'x-neu', de: 'Neue Übung' }; const get = (u: string | null) => as(u ? 'authenticated' : 'anon', u, 'app_content'); await call(A, 'content.save', { kind: 'exercise', id: 'x-neu', data: d, channel: 'beta' }); expect((await get(null)).items).toEqual([]); await call(A, 'content.publish', { kind: 'exercise', id: 'x-neu' }); expect((await get(null)).items).toEqual([]); await call(A, 'user.beta', { id: N, on: true }); expect((await get(N)).items[0].data.de).toBe('Neue Übung'); expect((await start(N)).content).toBe(1)
    await call(A, 'content.save', { kind: 'exercise', id: 'x-neu', data: { ...d, de: 'Geändert' }, channel: 'all' }); expect((await get(null)).items[0].data.de).toBe('Neue Übung'); await call(A, 'content.publish', { kind: 'exercise', id: 'x-neu' }); expect((await get(null)).items[0].data.de).toBe('Geändert'); await call(A, 'content.withdraw', { kind: 'exercise', id: 'x-neu' }); expect((await get(null)).items[0].data).toBeNull(); expect((await call(A, 'content.log', { kind: 'exercise', id: 'x-neu' })).rows.map((x: any) => x.act)).toEqual(['withdraw', 'publish', 'save', 'publish', 'save']); await expect(call(A, 'content.save', { kind: 'exercise', id: 'x', data: { id: 'y' } })).rejects.toThrow()
  })
})
