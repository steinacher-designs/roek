// @vitest-environment node
import { readFileSync } from 'node:fs'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { db, remove, wipe } from '../src/lib/db'
import { ingest, sync, type Remote, type Transport } from '../src/lib/cloud'

const A = '00000000-0000-0000-0000-00000000000a'; const B = '00000000-0000-0000-0000-00000000000b'
let pg: PGlite; let kept: string[] = []
/** Echte Migration in einer eingebetteten Postgres, mit den Rollen und der auth-Umgebung von Supabase */
beforeAll(async () => {
  pg = new PGlite()
  await pg.exec(`create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create table auth.users (id uuid primary key); insert into auth.users values ('${A}'),('${B}');
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$; grant usage on schema auth, public to anon, authenticated, service_role; grant execute on function auth.uid() to anon, authenticated;`)
  await pg.exec(readFileSync('supabase/migrations/20261225112327_roek.sql', 'utf8'))
  await pg.query(`insert into public.records (user_id, tbl, id, data, client_at) values ('${A}', 'activities', 'strava:1', '{}', 1), ('${A}', 'activities', 'garmin:1', '{}', 1)`)
  await pg.exec(readFileSync('supabase/migrations/20261225112348_verbindungen.sql', 'utf8')); kept = (await pg.query<{ id: string }>('select id from public.records')).rows.map(r => r.id)
})
const as = <T>(uid: string, role: string, f: (q: (s: string, p?: unknown[]) => Promise<{ rows: unknown[] }>) => Promise<T>) => pg.transaction(async tx => { await tx.query(`select set_config('app.uid', $1, true)`, [uid]); await tx.exec(`set local role ${role}`); return f((s, p) => tx.query(s, p) as never) }) as Promise<T>
const transport = (uid: string): Transport => ({ push: rows => as(uid, 'authenticated', async q => { await q('select public.push_records($1::jsonb)', [JSON.stringify(rows)]) }), pull: (after, limit) => as(uid, 'authenticated', async q => (await q('select tbl,id,data,deleted,client_at::float8 as client_at,seq::float8 as seq from public.records where seq > $1 order by seq limit $2', [after, limit])).rows as Remote[]) })
beforeEach(async () => { await wipe(); await pg.exec('truncate public.records') })
const ses = (id: string, name: string) => ({ id, name, status: 'done', sport: 'strength', startedAt: 1, exercises: [], pausedMs: 0, duration: 1, color: '#000', source: 'app' }) as never

describe('Synchronisierung gegen echte Postgres', () => {
  it('Strava-Kopien verschwinden aus der Cloud, Ereignisse sind für Browser gesperrt', async () => {
    expect(kept).toEqual(['garmin:1']); await expect(as(A, 'authenticated', q => q('select * from public.provider_events'))).rejects.toThrow(/permission denied/)
    await ingest([{ externalId: '5', name: 'Lauf', sportRaw: 'Run', startedAt: 1.7e12, duration: 1800, distance: 5000 }], 'strava'); await sync(transport(A)); expect((await as(A, 'authenticated', q => q(`select id from public.records where tbl = 'activities'`))).rows).toEqual([])
  })
  it('Wiederherstellung auf einem neuen Gerät und Löschungen', async () => {
    const t = transport(A); await db.sessions.put(ses('s1', 'Push')); await db.settings.update('main', { supabaseKey: 'geheim' }); await sync(t); await wipe(); expect(await db.sessions.count()).toBe(0)
    await sync(t); expect((await db.sessions.get('s1'))!.name).toBe('Push'); expect((await db.settings.get('main'))!.supabaseKey).toBe('')
    await remove('sessions', 's1'); await sync(t); await wipe(); await sync(t); expect(await db.sessions.get('s1')).toBeUndefined()
  })
  it('jüngere Änderung gewinnt, ein zweiter Lauf überträgt nichts Neues', async () => {
    const t = transport(A); await db.sessions.put(ses('s1', 'alt')); await sync(t); await t.push([{ tbl: 'sessions', id: 's1', data: { ...(ses('s1', 'veraltet') as object) }, deleted: false, client_at: 5 }]); await sync(t); expect((await db.sessions.get('s1'))!.name).toBe('alt')
    await t.push([{ tbl: 'sessions', id: 's1', data: { ...(ses('s1', 'neu') as object) }, deleted: false, client_at: Date.now() + 1000 }]); await sync(t); expect((await db.sessions.get('s1'))!.name).toBe('neu')
    await new Promise(r => setTimeout(r, 2200)); await sync(t); expect((await sync(t)).up).toBe(0)
  })
  it('laufendes Training bleibt lokal', async () => { await db.sessions.put({ ...(ses('live', 'x') as object), status: 'active' } as never); await sync(transport(A)); expect((await pg.query("select 1 from records where id='live'")).rows).toHaveLength(0) })
  it('Zeilenschutz: Fremde und Unangemeldete sehen und ändern nichts', async () => {
    await transport(A).push([{ tbl: 'body', id: 'x', data: { id: 'x' }, deleted: false, client_at: 1 }]); expect(await transport(B).pull(0, 10)).toEqual([])
    await expect(as(A, 'anon', q => q('select * from public.records'))).rejects.toThrow(/permission denied/)
    await expect(as(B, 'authenticated', q => q("insert into public.records(user_id,tbl,id,client_at) values ($1,'body','y',1)", [A]))).rejects.toThrow(/row-level security/)
    expect((await as(B, 'authenticated', q => q("delete from public.records returning id"))).rows).toEqual([]); for (const t of ['external_tokens', 'oauth_states', 'incoming_activities']) await expect(as(A, 'authenticated', q => q(`select * from public.${t}`))).rejects.toThrow(/permission denied/)
  })
  it('Konto löschen entfernt alle Daten', async () => { await transport(B).push([{ tbl: 'body', id: 'x', data: {}, deleted: false, client_at: 1 }]); await pg.query('delete from auth.users where id=$1', [B]); expect((await pg.query('select 1 from records where user_id=$1', [B])).rows).toEqual([]) })
})
describe('Aktivitäten von Garmin und Strava', () => {
  const x = { externalId: '1', name: 'Lauf', sportRaw: 'Run', startedAt: Date.parse('2026-12-01T07:00:00Z'), duration: 1800, distance: 5000 }
  it('kein Doppel zwischen den Diensten, Gelöschtes kommt nicht zurück', async () => {
    expect((await ingest([x], 'garmin')).added).toHaveLength(1); expect(await ingest([{ ...x, externalId: '99', startedAt: x.startedAt + 2000 }], 'strava')).toMatchObject({ dup: 1 }); expect(await ingest([x], 'garmin')).toMatchObject({ dup: 1 }); await remove('activities', 'garmin:1'); expect(await ingest([x], 'garmin')).toMatchObject({ dup: 1 }); expect(await db.activities.count()).toBe(0)
  })
  it('Krafttraining der Uhr wird ausgelassen, Radtyp erkannt', async () => { const r = await ingest([{ ...x, sportRaw: 'strength_training' }, { ...x, externalId: '2', startedAt: x.startedAt + 9e6, sportRaw: 'road_biking' }], 'garmin'); expect(r.ignored).toBe(1); expect(r.added[0].sport).toBe('ride') })
})
