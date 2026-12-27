/// <reference types="node" />
// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { STUB } from '../src/lib/duostub'
import { ORIGINALS } from '../src/studio/originals'

/* eslint-disable @typescript-eslint/no-explicit-any */
const [A, B, C, D, O] = ['a', 'b', 'c', 'd', 'e'].map(x => `00000000-0000-0000-0000-00000000000${x}`); let pg: PGlite
const as = (role: string, uid: string | null, q: string, p: unknown[] = []) => pg.transaction(async t => { await t.query(`select set_config('app.uid', $1, true), set_config('request.headers', '{}', true)`, [uid ?? '']); await t.exec(`set local role ${role}`); return (await t.query<any>(q, p)).rows })
const st = async (u: string, p: object) => (await as('authenticated', u, 'select public.studio($1::jsonb) as r', [JSON.stringify(p)]))[0].r
const adm = async (action: string, p: object = {}, who = O) => (await as('service_role', null, 'select public.admin_call($1, $2, $3::jsonb) as r', [who, action, JSON.stringify(p)]))[0].r
const push = (u: string, tbl: string, id: string, data: object) => as('authenticated', u, 'select public.push_records($1::jsonb)', [JSON.stringify([{ tbl, id, data: { id, ...data }, deleted: false, client_at: Date.now() }])])
const doc = { ...ORIGINALS[1].doc, name: 'Tobis Plan', geheim: 'x', days: ORIGINALS[1].doc.days.map(d => ({ ...d, items: d.items.map(i => ({ ...i, weight: 987 })) })) }
const cols = () => ({ id: crypto.randomUUID(), k: 'exercise', ref: 'bankdruecken', name: 'Bankdrücken' }); let P = ''
beforeAll(async () => {
  pg = new PGlite(); await pg.exec(STUB); for (const f of readdirSync('supabase/migrations').sort()) await pg.exec(readFileSync(`supabase/migrations/${f}`, 'utf8')); for (const [u, m] of [[A, 'a'], [B, 'b'], [C, 'c'], [D, 'd'], [O, 'o']]) await pg.query('insert into auth.users (id, email) values ($1, $2)', [u, `${m}@x.at`]); await pg.query(`select adm.make_owner('o@x.at')`)
  for (const [u, h] of [[A, 'judith'], [B, 'tobi'], [C, 'clara']]) await st(u, { a: 'me', handle: h, name: h[0].toUpperCase() + h.slice(1), open: u !== C })
})
describe('STUDIO am Server', () => {
  it('ohne Anmeldung zu, Tabellen für niemanden lesbar', async () => {
    await expect(as('anon', null, `select public.studio('{}')`)).rejects.toThrow(/permission denied/); for (const r of ['anon', 'authenticated']) for (const t of ['people', 'programs', 'versions', 'saves', 'live', 'pings', 'items', 'reports', 'drops']) await expect(as(r, A, `select * from stu.${t}`)).rejects.toThrow(/permission denied/)
    await expect(as('authenticated', A, `select stu.state('${B}')`)).rejects.toThrow(/permission denied/)
  })
  it('Benutzernamen: Form, doppelt, reserviert', async () => { await expect(st(D, { a: 'me', handle: 'x!', name: 'D' })).rejects.toThrow('3 bis 24'); await expect(st(D, { a: 'me', handle: 'TOBI', name: 'D' })).rejects.toThrow('schon vergeben'); await expect(st(D, { a: 'me', handle: 'roek.team', name: 'D' })).rejects.toThrow('reserviert'); await expect(st(D, { a: 'publish', doc })).rejects.toThrow('Studio-Profil') })
  it('Veröffentlichen prüft den Inhalt und lässt Gewichte und Fremdes weg', async () => {
    const r = await st(B, { a: 'publish', doc, info: { min: 70, muscles: ['Brust', 'Quadrizeps'], gear: ['Langhantel'] }, note: 'Erste Fassung' }); P = r.id; expect(r.v).toBe(1); const g = await st(A, { a: 'program', id: P }); expect(JSON.stringify(g.doc)).not.toMatch(/weight|geheim|987/); expect(g.doc.days[0].items[0]).toMatchObject({ ex: 'kniebeugen', sets: 5 }); expect(g.doc.phases[0].main).toEqual([5, 5])
    await expect(st(B, { a: 'publish', doc: { ...doc, days: [] } })).rejects.toThrow('unvollständig'); await expect(st(B, { a: 'publish', doc, cover: `${A}/x.jpg` })).rejects.toThrow('Bild fehlt')
  })
  it('neue Fassung, alte bleibt abrufbar, privat ist unsichtbar', async () => {
    const r = await st(B, { a: 'publish', id: P, doc: { ...doc, weeks: 10 }, info: { min: 70, muscles: ['Brust'], gear: ['Langhantel'] }, note: 'Zwei Wochen mehr' }); expect(r).toMatchObject({ id: P, v: 2 }); expect((await st(A, { a: 'program', id: P, v: 1 })).doc.weeks).toBe(8); expect((await st(A, { a: 'program', id: P })).doc.weeks).toBe(10)
    await st(B, { a: 'vis', id: P, vis: 'private' }); await expect(st(A, { a: 'program', id: P })).rejects.toThrow('nicht mehr verfügbar'); expect((await st(A, { a: 'find' })).rows).toEqual([]); await st(B, { a: 'vis', id: P, vis: 'public' }); const mine = await st(A, { a: 'publish', id: P, doc }); expect(mine.id).not.toBe(P); await st(A, { a: 'unpublish', id: mine.id })
  })
  it('Suche: Teilwort, Tippfehler, Filter, Personen; private Profile fehlen', async () => {
    const f = async (p: object) => (await st(A, { a: 'find', ...p })).rows.map((x: any) => x.name); expect(await f({ q: 'tobis' })).toEqual(['Tobis Plan']); expect(await f({ q: 'tobsi pan' })).toEqual([]); expect(await f({ q: 'langhntel' })).toContain('Tobis Plan'); expect(await f({ q: 'xylophon' })).toEqual([]); expect(await f({ gear: 'Kettlebell' })).toEqual([]); expect(await f({ days: 4, max: 80, goal: 'Kraft' })).toContain('Tobis Plan'); expect((await st(A, { a: 'find', q: 'tob' })).people.map((x: any) => x.handle)).toEqual(['tobi']); expect((await st(A, { a: 'find', q: 'clara' })).people).toEqual([]); await expect(st(A, { a: 'profile', id: 'clara' })).rejects.toThrow('privat')
  })
  it('Remix: Freigabe des Originals zählt, Quelle bleibt', async () => {
    const o = { id: P, v: 2, name: 'Tobis Plan', by: 'Tobi' }; const r = await st(A, { a: 'publish', doc: { ...doc, name: 'Mein Remix' }, origin: o }); expect((await st(B, { a: 'program', id: r.id })).origin).toEqual(o); await st(B, { a: 'publish', id: P, doc, remix: false }); await expect(st(A, { a: 'publish', doc, origin: o })).rejects.toThrow('nicht als Remix'); await expect(st(A, { a: 'publish', doc, origin: { ...o, id: crypto.randomUUID() } })).rejects.toThrow('nicht mehr')
  })
  it('Bewerten nur nach echter Einheit, nicht das Eigene', async () => {
    const s = [5, 4, 4, 5]; await expect(st(A, { a: 'rate', ref: P, s })).rejects.toThrow('absolvierten'); await expect(st(B, { a: 'rate', ref: P, s })).rejects.toThrow('Eigene'); await push(A, 'runs', 'r1', { ref: 'lokal', origin: { id: P }, tpl: { a: 'tpl-x' } }); await push(A, 'sessions', 's1', { status: 'active', templateId: 'tpl-x', duration: 60 }); await expect(st(A, { a: 'rate', ref: P, s })).rejects.toThrow('absolvierten')
    await push(A, 'sessions', 's2', { status: 'done', templateId: 'tpl-x', duration: 3000 }); expect(await st(A, { a: 'rate', ref: P, s, text: 'Klar aufgebaut' })).toMatchObject({ n: 1, avg: 4.5 }); expect((await st(B, { a: 'reviews', ref: P })).rows[0]).toMatchObject({ text: 'Klar aufgebaut', units: 1 }); await expect(st(A, { a: 'rate', ref: P, s: [9, 1, 1, 1] })).rejects.toThrow()
  })
  it('beliebt erst ab drei Personen, gespeichert von Freunden nur mit Freigabe', async () => {
    await st(A, { a: 'save', ref: 'o-upper' }); await st(B, { a: 'start', ref: 'o-upper' }); expect((await st(A, { a: 'feed' })).top).toEqual([]); await st(C, { a: 'save', ref: 'o-upper' }); expect((await st(A, { a: 'feed' })).top[0]).toMatchObject({ ref: 'o-upper', n: 3 })
    await st(B, { a: 'follow', user: A }); expect((await st(B, { a: 'feed' })).friends).toEqual([]); await st(A, { a: 'set', saves_open: true }); expect((await st(B, { a: 'feed' })).friends[0]).toMatchObject({ ref: 'o-upper', by: ['Judith'] }); await expect(st(B, { a: 'follow', user: C })).rejects.toThrow('nicht verfügbar')
  })
  it('Aktivität: aus, gegenseitig, Abonnenten', async () => {
    const live = async () => (await st(B, { a: 'state' })).live.map((x: any) => x.name); await st(A, { a: 'live', on: true, program: 'HEAVY METAL', unit: 'Bench' }); expect(await live()).toEqual([]); await st(A, { a: 'set', activity: 'mutual' }); await st(A, { a: 'live', on: true, program: 'HEAVY METAL', unit: 'Bench' }); expect(await live()).toEqual([]); await expect(st(B, { a: 'ping', user: A, k: 'strong' })).rejects.toThrow('nicht möglich')
    await st(A, { a: 'follow', user: B }); expect(await live()).toEqual(['Judith']); await st(B, { a: 'ping', user: A, k: 'join' }); expect((await st(A, { a: 'state' })).pings[0]).toMatchObject({ k: 'join', by: { name: 'Tobi' }, seen: false }); await st(A, { a: 'set', activity: 'off' }); expect(await live()).toEqual([])
  })
  it('gemeinsame Sammlung: Einladung, Rechte, Reihenfolge, Verlauf', async () => {
    const [x, y, z] = [cols(), { ...cols(), ref: 'kniebeugen', name: 'Kniebeugen' }, { ...cols(), ref: 'rdl', name: 'Rumänisches Kreuzheben' }]; let c = await st(A, { a: 'colnew', name: 'Mit Tobi', items: [x, y] }); const id = c.id; await expect(st(B, { a: 'col', id })).rejects.toThrow('nicht mehr verfügbar'); await st(A, { a: 'colinvite', id, user: '@tobi' }); await expect(st(B, { a: 'coladd', id, item: z })).rejects.toThrow('Kein Zugriff')
    expect((await st(B, { a: 'state' })).invites[0].name).toBe('Mit Tobi'); await st(B, { a: 'colanswer', id, yes: true }); await st(B, { a: 'coladd', id, item: z }); c = await st(A, { a: 'colmove', id, item: z.id, after: null }); expect(c.items.map((i: any) => i.ref)).toEqual(['rdl', 'bankdruecken', 'kniebeugen']); c = await st(B, { a: 'colmove', id, item: x.id, after: y.id }); expect(c.items.map((i: any) => i.ref)).toEqual(['rdl', 'kniebeugen', 'bankdruecken'])
    c = await st(B, { a: 'colsay', id, text: 'Dienstag?' }); expect(c.log[0]).toMatchObject({ by: 'Tobi', act: 'verschoben' }); await expect(st(B, { a: 'colinvite', id, user: 'clara' })).rejects.toThrow('gehört'); await st(A, { a: 'colinvite', id, user: B, role: 'view' }); await expect(st(B, { a: 'coldrop', id, item: x.id })).rejects.toThrow('nur ansehen'); await expect(st(C, { a: 'colsay', id, text: 'hi' })).rejects.toThrow('Kein Zugriff')
    await st(A, { a: 'colkick', id, user: B }); await expect(st(B, { a: 'col', id })).rejects.toThrow('nicht mehr verfügbar')
  })
  it('Blockieren trennt beide Seiten', async () => { await st(A, { a: 'block', user: B }); await expect(st(B, { a: 'profile', id: 'judith' })).rejects.toThrow('privat'); await expect(st(A, { a: 'program', id: P })).rejects.toThrow(); expect((await st(B, { a: 'state' })).following).toEqual([]); await st(A, { a: 'unblock', user: B }); expect((await st(A, { a: 'profile', id: 'tobi' })).name).toBe('Tobi') })
  it('Drops: nur mit Rolle, Entwurf und Termin bleiben verborgen', async () => {
    const drops = async () => (await as('anon', null, 'select public.studio_drops() as r'))[0].r; await expect(adm('studio.drop', { title: 'x', doc: {} }, A)).rejects.toThrow('Kein Zugriff'); const { id } = await adm('studio.drop', { title: 'Winter', text: 'Neu', doc: { programs: [{ id: 'd-winter', doc, cover: ORIGINALS[1].cover }] } }); expect(await drops()).toEqual([]); await adm('studio.live', { id, on: true, at: new Date(Date.now() + 36e5).toISOString() }); expect(await drops()).toEqual([]); expect((await adm('studio')).drops[0].state).toBe('plan'); await adm('studio.live', { id, on: true }); expect((await drops())[0]).toMatchObject({ title: 'Winter' }); expect(JSON.stringify(await drops())).not.toMatch(/987|geheim/); await adm('studio.live', { id, on: false }); expect(await drops()).toEqual([])
  })
  it('Melden, ausblenden, wieder zeigen', async () => { await st(A, { a: 'report', k: 'program', ref: P, reason: 'Beleidigend' }); const r = (await adm('studio')).reports[0]; expect(r).toMatchObject({ reason: 'Beleidigend', what: { title: 'Tobis Plan', by: 'tobi' } }); expect(JSON.stringify(r)).not.toMatch(/@x\.at/); await adm('studio.report', { id: r.id, do: 'hide' }); await expect(st(A, { a: 'program', id: P })).rejects.toThrow(); await expect(st(B, { a: 'publish', id: P, doc })).rejects.toThrow('ausgeblendet'); await adm('studio.report', { id: r.id, do: 'show' }); expect((await st(A, { a: 'program', id: P })).name).toBe('HEAVY METAL' === doc.name ? 'x' : 'Tobis Plan') })
  it('abgeschaltet heißt zu; Löschen räumt alles weg', async () => {
    await pg.exec(`update adm.flags set on_ = false where key = 'studiosocial'`); await expect(st(A, { a: 'state' })).rejects.toThrow('gerade nicht verfügbar'); await pg.exec(`update adm.flags set on_ = true where key = 'studiosocial'`); await st(B, { a: 'wipe' }); await expect(st(A, { a: 'program', id: P })).rejects.toThrow(); expect((await st(B, { a: 'state' })).me).toBeNull(); await pg.query('delete from auth.users where id = $1', [A]); expect((await pg.query<any>(`select (select count(*) from stu.cols where owner = $1) + (select count(*) from stu.saves where user_id = $1) as n`, [A])).rows[0].n).toBe(0)
  })
})
