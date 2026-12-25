import { PGlite } from '@electric-sql/pglite'
import { db } from './db'
import { dayKey } from './format'
import { STUB } from './duostub'
import { forgetSocial, planOf, tick, type Battle, type LiveData, type Note, type Social } from './social'

/* Nur für die Demo: dieselbe Datenbanklogik wie am Server, aber vollständig in diesem Browser.
   Die zweite Person ist ein Testpartner, der von selbst antwortet. In der richtigen App ist nichts davon enthalten. */
const SQL = Object.entries(import.meta.glob('../../supabase/migrations/*.sql', { query: '?raw', import: 'default', eager: true }) as Record<string, string>).sort(([a], [b]) => a.localeCompare(b)).map(x => x[1])
const ME = '00000000-0000-0000-0000-00000000000a'; const BOT = '00000000-0000-0000-0000-00000000000b'
export const TEST_NAME = 'Testpartner'; export const TEST_CODE = 'TESTTEST'
const NAME = 'roek-demo-duo'; const VER = `${SQL.reduce((n, x) => n + x.length, 0)}`; const HOUR = 36e5; const DAY = 24 * HOUR
/* eslint-disable @typescript-eslint/no-explicit-any */
type Args = Record<string, unknown>

async function create(): Promise<PGlite> {
  const pg = await PGlite.create(`idb://${NAME}`, { relaxedDurability: true })
  const ok = (await pg.query<{ n: number }>(`select count(*)::int as n from pg_namespace where nspname = 'soc'`)).rows[0].n && localStorage.getItem(NAME) === VER
  if (ok) return pg
  await pg.close(); await drop(); const f = await PGlite.create(`idb://${NAME}`, { relaxedDurability: true })
  await f.exec(STUB); for (const x of SQL) await f.exec(x); await f.exec(`insert into auth.users values ('${ME}'), ('${BOT}')`); localStorage.setItem(NAME, VER)
  return f
}
const drop = () => new Promise<void>(ok => { const r = indexedDB.deleteDatabase(`/pglite/${NAME}`); r.onsuccess = r.onerror = r.onblocked = () => ok() })
let box: Promise<PGlite> | null = null
const base = () => (box ??= create().then(async pg => { live(pg); setTimeout(() => void answer(), 1200); return pg }).catch(e => { box = null; throw e }))
let ready: PGlite | null = null; const live = (pg: PGlite) => { ready = pg }

const as = async (pg: PGlite, who: string, sql: string, p: unknown[] = []) => pg.transaction(async t => { await t.query(`select set_config('app.uid', $1, true)`, [who]); await t.exec('set local role authenticated'); return (await t.query<any>(sql, p)).rows })
const call = async (who: string, fn: string, a: Args = {}): Promise<any> => { const pg = ready ?? await base(); const k = Object.keys(a); return (await as(pg, who, `select public.${fn}(${k.map((x, i) => `${x} => $${i + 1}`).join(', ')}) as r`, k.map(x => (a[x] && typeof a[x] === 'object' ? JSON.stringify(a[x]) : a[x]))))[0]?.r ?? null }

/** Eigene Demo-Trainings bereitstellen, wie es sonst der Abgleich macht */
const sent = new Map<string, string>()
async function mine() {
  const rows: unknown[] = []; for (const t of ['sessions', 'activities', 'recurring', 'awards', 'settings'] as const) for (const r of (await db.table(t).toArray()) as { id: string }[]) { const data = t === 'settings' ? { id: r.id, daysPerWeek: (r as unknown as { daysPerWeek: number }).daysPerWeek } : r; const j = JSON.stringify(data); const k = `${t}:${r.id}`; if (sent.get(k) !== j) { sent.set(k, j); rows.push({ tbl: t, id: r.id, data, deleted: false, client_at: Date.now() }) } }
  for (let i = 0; i < rows.length; i += 200) await call(ME, 'push_records', { rows: rows.slice(i, i + 200) })
}

/* ---------- Testpartner ---------- */
let n = 0
const sets = (l: [string, string, number, number][], at: number) => l.map(([id, name, weight, reps]) => ({ exerciseId: id, name, kind: 'weight', unilateral: false, sets: [0, 1, 2].map(i => ({ type: 'A', done: true, weight, reps, doneAt: at + (i + 1) * 1000 })) }))
const push = (at: number, l: [string, string, number, number][], sec = 3600, end = at + sec * 1000) => { const id = `bot-${Date.now()}-${++n}`; return call(BOT, 'push_records', { rows: [{ tbl: 'sessions', id, deleted: false, client_at: Date.now(), data: { id, status: 'done', sport: 'strength', name: 'Training', startedAt: at, endedAt: end, duration: sec, exercises: sets(l, at) } }] }) }
const profile = { name: TEST_NAME, avatar: { k: 'mono', color: '#b7a88c', tex: 'none', text: 'T' }, share: { sessions: true, volume: true, records: true, weights: true }, tz: Intl.DateTimeFormat().resolvedOptions().timeZone }
const note = (cond: Args, vis: string, text: string, o: Args = {}) => call(BOT, 'note_save', { p: { id: crypto.randomUUID(), kind: 'text', body: { text }, cond, vis, ...o } })
const refresh = async () => { const s = await db.settings.get('main'); if (s) await tick(s) }

let acting: Promise<void> | null = null
/** Auf alles reagieren, was gerade auf den Testpartner wartet */
function answer(): Promise<void> {
  if (!box) return Promise.resolve() // inzwischen gelöscht
  return (acting ??= (async () => {
    const pg = await base(); let s: Social = await call(BOT, 'social_profile', { p: profile }); let any = false
    if (!(await pg.query(`select 1 from public.records where user_id = '${BOT}' limit 1`)).rows.length) for (let i = 8; i > 0; i--) await push(Date.now() - i * 3 * DAY, [['bankdruecken', 'Bankdrücken', 40, 8], ['kniebeugen', 'Kniebeugen', 50, 8]])
    // Einladungen annehmen, mit fester Kennung selbst einladbar sein
    const inv = (await pg.query<{ code: string }>(`select code from soc.invites where by_user = '${ME}' and claimed is null and expires_at > now()`)).rows
    for (const v of inv) { const r = await call(BOT, 'social_claim', { p_code: v.code }).catch(() => null); if (r && !r.error) { s = r; any = true } }
    if (!s.duo && s.invite?.claimed) { s = await call(BOT, 'duo_confirm', { p_yes: true }); any = true }
    if (!s.duo && !s.invite) { await call(BOT, 'duo_invite'); await pg.query(`update soc.invites set code = '${TEST_CODE}' where by_user = '${BOT}' and kind = 'duo'`) }
    for (const b of s.battles.filter(x => x.status === 'asked' && !x.mineMade)) { await call(BOT, 'battle_accept', { p_id: b.id, p_yes: true, p_goal: b.cats.includes('goal') ? { type: 'sessions', target: 3 } : null }); any = true }
    if (s.duo?.live?.status === 'invited' && !s.duo.live.host) { await call(BOT, 'live_join', { p_id: s.duo.live.id, p_session: 'bot' }); any = true }
    if (s.duo && !(await pg.query(`select 1 from soc.notes where from_user = '${BOT}' and duo = $1 limit 1`, [s.duo.id])).rows.length) {
      await note({ t: 'date', date: dayKey() }, 'surprise', 'Schön, dass du da bist.\n\nSo sieht eine Nachricht aus, wenn sie aufgeht. Eine zweite liegt versiegelt für dein nächstes Training bereit.'); await note({ t: 'next' }, 'sealed', 'Geschafft. Diese Nachricht ist aufgegangen, weil du trainiert hast.'); any = true
    }
    if (any) await refresh()
  })().catch(e => console.warn('Testpartner', e)).finally(() => { acting = null }))
}

/** Im gemeinsamen Training mitziehen: Satz für Satz, passend zum Abwechseln */
let run: { id: string; ex: Map<string, number>; key: string; start: number } | null = null
async function follow(id: string, d: LiveData | null) {
  if (d) last = d; const m = last; if (!m) return; if (run?.id !== id) run = { id, ex: new Map(), key: '', start: Date.now() }
  const l = (await call(BOT, 'live_put', { p_id: id, p_data: null })) as { host: boolean; status: string } | null; if (!l || l.status !== 'active') return
  const cur = m.ex.find(e => e.id === m.now) ?? m.ex.find(e => e.done < e.total); const key = JSON.stringify([cur?.id, cur?.done, cur && run.ex.get(cur.id)])
  for (const e of m.ex) if (e.id !== cur?.id) run.ex.set(e.id, Math.max(run.ex.get(e.id) ?? 0, e.done))
  if (cur) { const have = run.ex.get(cur.id) ?? 0; const want = Math.min(cur.total, cur.done + (l.host ? 1 : 0)); if (have < want && key === run.key) run.ex.set(cur.id, have + 1) } run.key = key
  await call(BOT, 'live_put', { p_id: id, p_data: { now: cur?.id ?? null, ex: m.ex.map(e => { const done = run!.ex.get(e.id) ?? 0; return { id: e.id, name: e.name, total: e.total, done, ...(done ? { last: '40 kg × 8' } : {}) } }) } })
}
let last: LiveData | null = null
async function finish(id: string, sum: Args | null) {
  if (!box) return
  if (sum) { const at = Date.now() - Number(sum.sec ?? 60) * 1000; await push(at, [['bankdruecken', 'Bankdrücken', 40, 8], ['kniebeugen', 'Kniebeugen', 50, 8]], Number(sum.sec ?? 60), Date.now()) }
  await call(BOT, 'live_finish', { p_id: id, p_session: 'bot', p_summary: sum ? { ...sum, volume: 1680, reps: 48, records: 0 } : null }); run = null; last = null; await refresh()
}

/* ---------- Was man den Testpartner tun lassen kann ---------- */
export const bot = {
  /** Trainiert und erfüllt dabei die Bedingungen der Nachrichten, die du ihm hinterlegt hast */
  async train() {
    const pg = await base(); const l = (await pg.query<{ cond: Note['cond'] }>(`select cond from soc.notes where to_user = '${BOT}' and unlocked_at is null`)).rows.map(x => x.cond!); const best = (await pg.query<{ kg: number }>(`select coalesce(max(kg), 40)::float8 as kg from soc.lift where user_id = '${BOT}' and ex = 'bankdruecken'`)).rows[0].kg
    const at = Date.now(); await push(at, [['bankdruecken', 'Bankdrücken', best + 2.5, 8], ...l.filter(c => c.ex).map(c => [c.ex!, c.name ?? 'Übung', c.t === 'record' ? best + 5 : c.kg || 20, c.reps ?? 8] as [string, string, number, number])], 2700)
    const s: Social = await call(BOT, 'social_tick'); const open = s.notes.filter(x => !x.mine && x.unlocked && !x.opened); for (const x of open) await call(BOT, 'note_open', { p_id: x.id }); await refresh(); return open.length
  },
  async invite() { const l = (await db.templates.toArray()).find(t => t.sport === 'strength' && !t.archived && t.items.length); await call(BOT, 'live_start', { p: { name: l?.name ?? 'Push', alternate: true, plan: l ? planOf(l, new Map((await db.exercises.toArray()).map(e => [e.id, e]))) : [], session: 'bot' } }); await refresh() },
  async challenge() { await call(BOT, 'battle_create', { p: { name: 'Testbattle', days: 7, startOn: dayKey(), cats: ['plan', 'records', 'streak'], stake: 'Ein Kaffee', with: ME } }); await refresh() },
  async letter() { await note({ t: 'date', date: dayKey() }, 'surprise', 'Nur eine kleine Nachricht zum Ausprobieren.'); await refresh() },
  /** Zeitsprung: laufende Battles enden jetzt */
  async endBattles(l: Battle[]) { const pg = await base(); for (const b of l) await pg.query(`update soc.battles set start_at = start_at - (end_at - now()), end_at = now(), start_on = start_on - ceil(extract(epoch from end_at - now()) / 86400)::int where id = $1 and status = 'active'`, [b.id]); await call(BOT, 'social_tick'); await refresh() },
  async remove() { const s = await db.settings.get('main'); try { await (await base()).close() } catch { /* war nicht offen */ } box = null; ready = null; sent.clear(); run = null; last = null; localStorage.removeItem(NAME); await drop(); await db.media.where('id').startsWith('duo:').delete(); await db.meta.where('id').startsWith('duo:').delete(); await db.meta.delete('letters'); await forgetSocial(); if (s) await db.settings.update('main', { ext: { ...s.ext, duo: false, battle: false, foryou: false } }) },
}

/* ---------- Gleiche Aufrufe wie beim echten Server ---------- */
const AFTER: Record<string, number> = { duo_invite: 6000, duo_confirm: 1200, social_claim: 2200, battle_create: 2500, live_start: 2500, duo_end: 500, social_unblock: 500 }
const fail = (e: unknown) => ({ data: null, error: { message: (e as Error).message } })
const api = {
  auth: { getSession: async () => ({ data: { session: { user: { id: ME }, access_token: 'demo' } } }) },
  rpc: async (fn: string, a: Args = {}) => {
    try {
      if (fn === 'social_tick' || fn === 'social_profile') await mine()
      const data = await call(ME, fn, a); if (AFTER[fn]) setTimeout(() => void answer(), AFTER[fn])
      if (fn === 'live_put') void follow(a.p_id as string, a.p_data as LiveData | null).catch(() => {}); if (fn === 'live_finish') setTimeout(() => void finish(a.p_id as string, a.p_summary as Args | null).catch(() => {}), 1500)
      return { data, error: null }
    } catch (e) { return fail(e) }
  },
  storage: { from: () => ({
    upload: async (path: string, f: Blob) => { try { await as(await base(), ME, `insert into storage.objects (bucket_id, name, metadata) values ('for-you', $1, $2)`, [path, JSON.stringify({ size: f.size })]); await db.media.put({ id: `duo:${path}`, blob: await f.arrayBuffer(), at: Date.now() }); await db.meta.put({ id: `duo:type:${path}`, value: f.type }); return { data: { path }, error: null } } catch (e) { return fail(e) } },
    remove: async (l: string[]) => { for (const p of l) { await as(await base(), ME, 'delete from storage.objects where name = $1', [p]); await db.media.delete(`duo:${p}`) } return { data: [], error: null } },
    download: async (p: string) => { const m = await db.media.get(`duo:${p}`); return m ? { data: new Blob([m.blob], { type: String((await db.meta.get(`duo:type:${p}`))?.value ?? '') }), error: null } : fail(new Error('Nicht gefunden')) },
  }) },
}
export const client = () => api
