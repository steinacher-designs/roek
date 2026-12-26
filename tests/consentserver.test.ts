/// <reference types="node" />
// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { STUB } from '../src/lib/duostub'

/* eslint-disable @typescript-eslint/no-explicit-any */
const U = Array.from({ length: 6 }, (_, i) => `00000000-0000-0000-0000-00000000000${i + 1}`); const O = U[0]
let pg: PGlite
beforeAll(async () => { pg = new PGlite(); await pg.exec(STUB); for (const f of readdirSync('supabase/migrations').sort()) await pg.exec(readFileSync(`supabase/migrations/${f}`, 'utf8')) })
const ser = (x: unknown) => (x && typeof x === 'object' ? JSON.stringify(x) : x)
const as = async (role: string, uid: string | null, fn: string, a: Record<string, unknown> = {}): Promise<any> => pg.transaction(async t => { await t.query(`select set_config('app.uid', $1, true), set_config('request.headers', '{"x-forwarded-for":"1.1.1.1"}', true)`, [uid ?? '']); await t.exec(`set local role ${role}`); const k = Object.keys(a); return (await t.query<any>(`select public.${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as r`, k.map(x => ser(a[x])))).rows[0].r })
const CATS = ['stats', 'reports', 'training', 'health', 'food', 'extra']
const entry = (on: boolean | Record<string, boolean>, at = Date.now() - 1000, o = {}) => ({ id: crypto.randomUUID(), at, policy: '1.0', how: 'own', cats: Object.fromEntries((typeof on === 'boolean' ? CATS.map(c => [c, on] as const) : Object.entries(on)).map(([c, v]) => [c, { on: v, v: 1 }])), ...o })
const put = (u: string | null, log: unknown[]) => as(u ? 'authenticated' : 'anon', u, 'consent_sync', { p: { log } })
const stats = (p = {}) => as('service_role', null, 'admin_call', { p_actor: O, p_action: 'privacy', p })
beforeEach(async () => { await pg.exec(`truncate auth.users cascade; truncate adm.rate`); for (const [i, u] of U.entries()) await pg.query(`insert into auth.users (id, email) values ($1, $2)`, [u, `u${i}@x.at`]); await pg.query(`select adm.make_owner('u0@x.at')`) })

describe('Einwilligungen auf dem Server', () => {
  it('nur angemeldet, nur die eigenen, ohne Doppelte', async () => {
    await expect(put(null, [entry(true)])).rejects.toThrow(/permission denied/); const e = entry(true); await put(U[1], [e]); expect(await put(U[1], [e, entry({ stats: false })])).toHaveLength(2); expect(await put(U[2], [])).toEqual([])
    for (const r of ['anon', 'authenticated']) for (const t of ['consents', 'choices']) await expect(pg.transaction(async x => { await x.exec(`set local role ${r}`); await x.query(`select * from adm.${t}`) })).rejects.toThrow(/permission denied/)
  })
  it('eine gespeicherte Entscheidung lässt sich nicht umschreiben, Unbekanntes fällt weg, Zukunft wird gekappt', async () => {
    const e = entry({ stats: false }); await put(U[1], [e]); await put(U[1], [{ ...e, cats: { stats: { on: true, v: 1 } } }]); expect((await put(U[1], []))[0].cats).toEqual({ stats: { on: false, v: 1 } })
    const r = await put(U[2], [{ ...entry({ stats: true, gewicht: true }, Date.now() + 9e9) }, { ...entry({}), cats: { stats: { on: 'ja' } } }]); expect(r).toHaveLength(1); expect(r[0].cats).toEqual({ stats: { on: true, v: 1 } }); expect(r[0].at).toBeLessThan(Date.now() + 5000)
  })
  it('Angaben am Konto nur mit Einwilligung, ein Nein löscht sie', async () => {
    const start = (p = {}) => as('authenticated', U[1], 'app_start', { p: { v: '2.7.0', ...p } }); const acc = async () => (await pg.query<any>(`select v, seen_at, ext from adm.accounts where user_id = $1`, [U[1]])).rows[0]
    expect((await start({ ext: null })).flags).toBeTruthy(); expect(await acc()).toBeUndefined(); await start({ ext: ['duo'] }); expect(await acc()).toMatchObject({ v: '2.7.0', ext: ['duo'] })
    await put(U[1], [entry({ extra: false })]); expect(await acc()).toEqual({ v: null, seen_at: null, ext: null }); await start({ ext: ['duo'] }); expect((await acc()).v).toBeNull()
  })
  it('Verwaltung: Summen, Widerrufe und Offene, Anteile erst ab fünf Konten', async () => {
    const h = 36e5; const now = Date.now(); await put(U[0], [entry(true, now - 5 * h)]); await put(U[1], [entry(true, now - 4 * h), entry({ stats: false, health: false }, now - h)]); let r = await stats()
    expect(r).toMatchObject({ accounts: 6, decided: 2, total: 3, withdrawn: 2, refused: null, policies: [['1.0', 2]] }); expect(Object.values(r.cats)).toEqual(CATS.map(() => null))
    await put(U[2], [entry(false)]); await put(U[3], [entry(false)]); await put(U[4], [entry({ stats: true })]); r = await stats(); expect(r.decided).toBe(4); expect(r.cats.stats).toEqual([2, 5]); expect(r.cats.health).toBeNull()
    await put(U[4], [entry(true)]); r = await stats(); expect(r.refused).toBe(2); expect(r.cats.health).toEqual([2, 5]); expect(r.consents.reduce((n: number, x: any) => n + x[1], 0)).toBe(r.total); expect(r.withdrawals.reduce((n: number, x: any) => n + x[1], 0)).toBe(2); expect(JSON.stringify(r)).not.toMatch(/u\d@x|0000-0000/)
    await expect(as('service_role', null, 'admin_call', { p_actor: U[1], p_action: 'privacy', p: {} })).rejects.toThrow('Kein Zugriff'); await pg.query(`delete from auth.users where id = $1`, [U[4]]); expect((await stats()).cats.health).toBeNull()
  })
})
