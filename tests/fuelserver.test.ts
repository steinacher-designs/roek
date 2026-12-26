/// <reference types="node" />
// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { STUB } from '../src/lib/duostub'
import { SYNC_TABLES } from '../src/lib/db'
/* eslint-disable @typescript-eslint/no-explicit-any */
const A = '00000000-0000-0000-0000-00000000000a'; const B = '00000000-0000-0000-0000-00000000000b'; const C = '00000000-0000-0000-0000-00000000000c'; let pg: PGlite; let duo = ''
const as = (role: string, uid: string | null, q: string, p: unknown[] = []) => pg.transaction(async t => { await t.query(`select set_config('app.uid', $1, true)`, [uid ?? '']); await t.exec(`set local role ${role}`); return (await t.query<any>(q, p)).rows })
const cook = async (u: string, p: object) => (await as('authenticated', u, 'select public.social_cook($1::jsonb) as r', [JSON.stringify(p)]))[0].r
beforeAll(async () => { pg = new PGlite(); await pg.exec(STUB); for (const f of readdirSync('supabase/migrations').sort()) await pg.exec(readFileSync(`supabase/migrations/${f}`, 'utf8')); await pg.exec(`insert into auth.users (id, email) values ('${A}', 'a@x.at'), ('${B}', 'b@x.at'), ('${C}', 'c@x.at'); insert into soc.people (user_id, name) values ('${A}', 'Anna'), ('${B}', 'Ben'), ('${C}', 'Cem')`); duo = (await pg.query<any>(`insert into soc.duos (a, b) values ('${A}', '${B}') returning id`)).rows[0].id })
describe('FUEL am Server', () => {
  it('jede Tabelle der App ist im Abgleich erlaubt, fremde Zeilen bleiben unsichtbar', async () => {
    for (const t of SYNC_TABLES) await as('authenticated', A, 'select public.push_records($1::jsonb)', [JSON.stringify([{ tbl: t, id: 'x1', data: { id: 'x1', name: 'geheim-essen' }, deleted: false, client_at: 10 }])]); expect((await as('authenticated', A, 'select count(*)::int as n from public.records'))[0].n).toBe(SYNC_TABLES.length); expect((await as('authenticated', B, 'select count(*)::int as n from public.records'))[0].n).toBe(0); await expect(as('authenticated', A, 'select public.push_records($1::jsonb)', [JSON.stringify([{ tbl: 'fremd', id: 'x', data: {}, deleted: false, client_at: 1 }])])).rejects.toThrow()
  })
  it('in der Verwaltung taucht kein Ernährungseintrag auf', async () => { await pg.exec(`insert into adm.roles values ('${C}', 'owner')`); for (const a of ['overview', 'analytics', 'users', 'system', 'flags']) expect(JSON.stringify(await as('service_role', null, 'select public.admin_call($1, $2, $3) as r', [C, a, '{}']))).not.toMatch(/geheim-essen|foodlog|fooddays|mealplans/); const f = (await as('anon', null, `select public.app_start('{}') as r`))[0].r.flags; expect(f.fuel).toBe(true) })
  it('gemeinsam kochen: nur verbunden, eigene Portion, Liste rechnet zusammen', async () => {
    await expect(as('anon', null, `select public.social_cook('{}')`)).rejects.toThrow(/permission denied/); await expect(cook(C, {})).rejects.toThrow('niemandem verbunden'); await expect(as('authenticated', A, 'select * from soc.dishes')).rejects.toThrow(/permission denied/)
    let r = await cook(A, { a: 'dish', recipe: 'chili-con-carne', name: 'Chili con Carne' }); expect(r.dishes[0]).toMatchObject({ by: 'me', mine: null, theirs: null }); const id = r.dishes[0].id; await cook(A, { a: 'portion', id, portion: 1.5 }); r = await cook(B, { a: 'portion', id, portion: 1 }); expect(r.dishes[0]).toMatchObject({ by: 'you', mine: 1, theirs: 1.5 }); await expect(cook(A, { a: 'portion', id, portion: 99 })).rejects.toThrow('ungültig')
    await cook(A, { a: 'item', items: [{ name: 'Langkornreis', key: 'reis', g: 200, per: 'g', aisle: 'G' }] }); r = await cook(B, { a: 'item', items: [{ name: 'Reis', key: 'reis', g: 100, per: 'g', aisle: 'G' }, { name: 'Servietten', g: null, per: 'g', aisle: 'zz' }] }); expect(r.items).toHaveLength(2); expect(r.items.find((i: any) => i.key === 'reis').g).toBe(300); expect(r.items.find((i: any) => i.name === 'Servietten').aisle).toBe('S'); await cook(B, { a: 'tick', id: r.items[0].id, done: true }); r = await cook(A, { a: 'clear' }); expect(r.items).toHaveLength(1); await expect(cook(A, { a: 'dish', recipe: "x'; drop", name: 'x' })).rejects.toThrow('ungültig')
  })
  it('beim Trennen ist alles Gemeinsame weg', async () => { await pg.exec(`update soc.duos set ended_at = now() where id = '${duo}'`); expect((await pg.query<any>('select (select count(*) from soc.dishes)::int + (select count(*) from soc.groceries)::int as n')).rows[0].n).toBe(0); await expect(cook(A, {})).rejects.toThrow('niemandem verbunden') })
})
