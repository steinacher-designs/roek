/// <reference types="node" />
// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { STUB } from '../src/lib/duostub'
/* eslint-disable @typescript-eslint/no-explicit-any */
const A = '00000000-0000-0000-0000-00000000000a'; const B = '00000000-0000-0000-0000-00000000000b'; let pg: PGlite
const as = (role: string, uid: string | null, q: string, p: unknown[] = []) => pg.transaction(async t => { await t.query(`select set_config('app.uid', $1, true)`, [uid ?? '']); await t.exec(`set local role ${role}`); return (await t.query<any>(q, p)).rows })
beforeAll(async () => { pg = new PGlite(); await pg.exec(STUB); for (const f of readdirSync('supabase/migrations').sort()) await pg.exec(readFileSync(`supabase/migrations/${f}`, 'utf8')); await pg.exec(`insert into auth.users (id, email) values ('${A}', 'a@x.at'), ('${B}', 'b@x.at'); insert into soc.push_subs (endpoint, user_id, p256dh, auth) values ('https://push.apple.com/1', '${A}', 'x', 'y')`) })
describe('ADAPT am Server', () => {
  it('Gesundheitswerte sind für Browser und Verwaltung unerreichbar', async () => {
    await pg.exec(`insert into public.incoming_health (user_id, key, date, value) values ('${A}', 'hrv', '2026-12-26', 61)`); for (const r of ['anon', 'authenticated']) await expect(as(r, A, 'select * from public.incoming_health')).rejects.toThrow(/permission denied/)
    await pg.exec(`insert into adm.roles values ('${B}', 'owner')`); for (const a of ['overview', 'analytics', 'users', 'system']) expect(JSON.stringify(await as('service_role', null, 'select public.admin_call($1, $2, $3) as r', [B, a, '{}']))).not.toMatch(/hrv|"61"|incoming_health/)
    expect(readFileSync('supabase/migrations/20261226105137_admin_2.sql', 'utf8')).not.toContain('incoming_health')
  })
  it('Erinnerung: nur mit Anmeldung, einmal am Tag, ohne persönliche Angaben', async () => {
    await expect(as('anon', null, `select public.remind_set('07:30', 'Europe/Vienna')`)).rejects.toThrow(/permission denied/); await expect(as('authenticated', A, `select public.remind_set('25:00', 'Europe/Vienna')`)).rejects.toThrow('ungültig'); const now = (await pg.query<any>(`select to_char(now() at time zone 'Europe/Vienna', 'HH24:MI') as t`)).rows[0].t
    await as('authenticated', A, 'select public.remind_set($1, $2)', [now, 'Europe/Vienna']); expect((await pg.query<any>('select adm.remind() as n')).rows[0].n).toBe(1); expect((await pg.query<any>('select adm.remind() as n')).rows[0].n).toBe(0); expect((await pg.query<any>('select body, url from soc.notices')).rows).toEqual([{ body: 'Kurzer Check-in für heute?', url: '#/adapt' }])
    await as('authenticated', A, 'select public.remind_set(null, null)'); expect((await pg.query<any>('select count(*)::int as n from public.reminders')).rows[0].n).toBe(0)
  })
  it('der Zeitplan weist sich mit einem Schlüssel aus, den niemand sonst lesen kann', async () => { await expect(as('authenticated', A, `select public.push_cron('x')`)).rejects.toThrow(/permission denied/); const k = (await pg.query<any>(`select value #>> '{}' as k from soc.keys where id = 'cron'`)).rows[0].k; expect((await as('service_role', null, 'select public.push_cron($1) as ok', [k]))[0].ok).toBe(true); expect((await as('service_role', null, `select public.push_cron('falsch-falsch-falsch-falsch') as ok`))[0].ok).toBe(false) })
  it('Strava in ADAPT ist anfangs aus', async () => { const f = (await as('anon', null, `select public.app_start('{}') as r`))[0].r.flags; expect(f.adapt).toBe(true); expect(f.adaptstrava).toBe(false) })
})
