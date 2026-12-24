import type { SupabaseClient, Session as Auth } from '@supabase/supabase-js'
import type { Activity, Settings } from './types'
import { asRemote, db, SYNC_TABLES, type SyncTable } from './db'
import { dayKey } from './format'
import { findDuplicate, linkPlan } from './plan'
import { parseFile, sportOf, derive, thin } from './importers'
import type { TrackPoint } from './types'

const env = import.meta.env
export const cloudConfig = (s: Pick<Settings, 'supabaseUrl' | 'supabaseKey'>) => { const url = (s.supabaseUrl || env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, ''); const key = (s.supabaseKey || env.VITE_SUPABASE_PUBLISHABLE_KEY || '').trim(); return url && key ? { url, key } : null }
let client: SupabaseClient | null = null; let sig = ''
export async function getClient(s: Pick<Settings, 'supabaseUrl' | 'supabaseKey'>): Promise<SupabaseClient | null> {
  const c = cloudConfig(s); if (!c) return null
  if (/^sb_secret_|service_role/.test(c.key) || isServiceJwt(c.key)) throw new Error('Das ist ein geheimer Schlüssel. In die App gehört nur der Publishable Key.')
  if (!client || sig !== c.url + c.key) { const { createClient } = await import('@supabase/supabase-js'); client = createClient(c.url, c.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'roek-auth' } }); sig = c.url + c.key }
  return client
}
const isServiceJwt = (k: string) => { try { return JSON.parse(atob(k.split('.')[1])).role === 'service_role' } catch { return false } }
export async function getAuth(s: Settings): Promise<Auth | null> { const c = await getClient(s); return c ? (await c.auth.getSession()).data.session : null }
export function explain(e: unknown): string {
  const m = String((e as Error)?.message ?? e)
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'Keine Verbindung. Prüfe das Internet und die Projekt-Adresse.'
  if (/Invalid login/i.test(m)) return 'E-Mail oder Passwort stimmen nicht.'
  if (/Email not confirmed/i.test(m)) return 'Bitte zuerst den Link in der Bestätigungsmail öffnen.'
  if (/already registered/i.test(m)) return 'Für diese E-Mail gibt es schon ein Konto. Melde dich an.'
  if (/Password should|weak/i.test(m)) return 'Das Passwort ist zu kurz oder zu einfach.'
  if (/relation .*records|push_records|schema cache/i.test(m)) return 'Die Datenbank ist noch nicht eingerichtet. Führe die Datei supabase/migrations aus der Anleitung aus.'
  return m
}
/** Backend-Funktion aufrufen. Fehlertexte kommen aus der Funktion selbst, nichts wird simuliert. */
export async function call<T>(s: Settings, name: string, body: unknown): Promise<T> {
  const c = await getClient(s); if (!c) throw new Error('Dafür brauchst du zuerst die Cloud-Verbindung.')
  const { data } = await c.auth.getSession(); if (!data.session) throw new Error('Bitte zuerst im Cloud-Konto anmelden.')
  const cfg = cloudConfig(s)!; const r = await fetch(`${cfg.url}/functions/v1/${name}`, { method: 'POST', headers: { 'content-type': 'application/json', apikey: cfg.key, authorization: `Bearer ${data.session.access_token}` }, body: JSON.stringify(body) })
  const j = await r.json().catch(() => null) as { error?: string } | null
  if (!r.ok) throw new Error(r.status === 404 ? `Die Funktion „${name}“ ist noch nicht installiert. Siehe Anleitung, Schritt Supabase.` : j?.error ?? `Fehler ${r.status}`)
  return j as T
}

/* ---------- Synchronisierung ---------- */
export interface Remote { tbl: string; id: string; data: Record<string, unknown> | null; deleted: boolean; client_at: number; seq: number }
export interface Transport { push: (rows: Omit<Remote, 'seq'>[]) => Promise<void>; pull: (after: number, limit: number) => Promise<Remote[]> }
const PAGE = 500
/** Geräteübergreifender Abgleich je Datensatz, die jüngere Änderung gewinnt. Laufende Trainings bleiben auf dem Gerät. */
export async function sync(t: Transport, key = 'default'): Promise<{ up: number; down: number }> {
  const ck = `sync:${key}`; const st = ((await db.meta.get(ck))?.value as { seq: number; pushed: number } | undefined) ?? { seq: 0, pushed: 0 }; const began = Date.now(); let down = 0; let up = 0
  let cur = Math.max(0, st.seq - 200); let top = st.seq
  for (;;) {
    const rows = await t.pull(cur, PAGE); if (!rows.length) break
    await asRemote(() => db.transaction('rw', [...SYNC_TABLES.map(x => db.table(x)), db.tombstones], async () => {
      for (const r of rows) {
        if (!SYNC_TABLES.includes(r.tbl as SyncTable)) continue
        const tb = db.table(r.tbl); const old = await tb.get(r.id); const dead = await db.tombstones.get(`${r.tbl}:${r.id}`); const mine = Math.max(old?.updatedAt ?? 0, dead?.at ?? 0)
        if (r.client_at <= mine || (r.tbl === 'sessions' && old?.status === 'active')) continue
        if (r.deleted) { await tb.delete(r.id); await db.tombstones.put({ id: `${r.tbl}:${r.id}`, tbl: r.tbl, row: r.id, at: r.client_at }) }
        else if (r.data) {
          if (r.tbl === 'awards') { const same = await db.awards.where('key').equals(String(r.data.key)).first(); if (same && same.id !== r.id) await db.awards.delete(same.id) }
          // Zugangsdaten und Einrichtung des Geräts bleiben lokal
          const keep = r.tbl === 'settings' && old ? { supabaseUrl: old.supabaseUrl, supabaseKey: old.supabaseKey, onboarded: old.onboarded || r.data.onboarded } : {}
          await tb.put({ ...r.data, ...keep, id: r.id, updatedAt: r.client_at }); await db.tombstones.delete(`${r.tbl}:${r.id}`)
        }
        down++
      }
    }))
    cur = Math.max(...rows.map(r => r.seq)); top = Math.max(top, cur); if (rows.length < PAGE) break
  }
  const out: Omit<Remote, 'seq'>[] = []
  for (const tbl of SYNC_TABLES) for (const r of await db.table(tbl).filter(x => (x.updatedAt ?? 1) > st.pushed).toArray()) {
    if (tbl === 'sessions' && r.status === 'active') continue
    const data = tbl === 'settings' ? { ...r, supabaseUrl: '', supabaseKey: '' } : tbl === 'scans' ? { ...r, pages: [] } : r
    out.push({ tbl, id: r.id, data, deleted: false, client_at: r.updatedAt ?? 1 })
  }
  for (const x of await db.tombstones.where('at').above(st.pushed).toArray()) out.push({ tbl: x.tbl, id: x.row, data: null, deleted: true, client_at: x.at })
  for (let i = 0; i < out.length; i += 200) { await t.push(out.slice(i, i + 200)); up += Math.min(200, out.length - i) }
  // Kleine Überlappung fängt Änderungen ab, die während des Abgleichs entstanden sind
  await db.meta.put({ id: ck, value: { seq: top, pushed: began - 1000 } }); await db.meta.put({ id: 'lastSync', value: began })
  return { up, down }
}
let running: Promise<{ up: number; down: number }> | null = null
export async function syncNow(s: Settings) {
  if (running) return running
  running = (async () => {
    const c = await getClient(s); const a = c && (await c.auth.getSession()).data.session; if (!c || !a) throw new Error('Bitte zuerst anmelden.')
    return sync({
      push: async rows => { const { error } = await c.rpc('push_records', { rows }); if (error) throw error },
      pull: async (after, limit) => { const { data, error } = await c.from('records').select('tbl,id,data,deleted,client_at,seq').gt('seq', after).order('seq').limit(limit); if (error) throw error; return data as Remote[] },
    }, a.user.id)
  })()
  try { return await running } finally { running = null }
}

/* ---------- Aktivitäten von außen ---------- */
export type Incoming = Omit<Partial<Activity>, 'id' | 'day'> & { externalId: string; startedAt: number; duration: number; sportRaw?: string; name: string }
/** Neue Aktivitäten übernehmen, Doppeltes erkennen, passende Planeinträge verknüpfen */
export async function ingest(list: Incoming[], source: Activity['source']): Promise<{ added: Activity[]; dup: number; ignored: number }> {
  const all = await db.activities.toArray(); const gone = new Set((await db.tombstones.where('id').startsWith('activities:').toArray()).map(t => t.row)); const added: Activity[] = []; let dup = 0; let ignored = 0
  for (const { sportRaw, ...x } of list) {
    const sport = x.sport ?? sportOf(sportRaw)
    // Krafttraining der Uhr gehört nicht zur Ausdauer, das Trainingsbuch führt es genauer
    if (/strength|weight|yoga|pilates|workout/i.test(sportRaw ?? '')) { ignored++; continue }
    const a: Activity = { ...x, id: `${source}:${x.externalId}`, sport, source, day: dayKey(x.startedAt) } as Activity
    if (gone.has(a.id) || findDuplicate(a, all)) { dup++; continue }
    all.push(a); added.push(a); await db.activities.put(a)
    const p = await linkPlan({ day: a.day, sport: a.sport, activityId: a.id }); if (p) await db.activities.update(a.id, { planId: p })
  }
  return { added, dup, ignored }
}
export async function importFiles(files: Iterable<{ name: string; arrayBuffer: () => Promise<ArrayBuffer> }>, maxHr: number | null): Promise<{ added: Activity[]; dup: number; errors: string[] }> {
  const added: Activity[] = []; const errors: string[] = []; let dup = 0
  for (const f of files) try {
    for (const { activity: a, points } of await parseFile(f, maxHr)) {
      if (findDuplicate(a, await db.activities.toArray())) { dup++; continue }
      await db.transaction('rw', db.activities, db.tracks, async () => { await db.activities.add(a); if (points.length > 1) await db.tracks.put({ id: a.id, points }) })
      const p = await linkPlan({ day: a.day, sport: a.sport, activityId: a.id }); if (p) await db.activities.update(a.id, { planId: p }); added.push(a)
    }
  } catch (e) { errors.push(`${f.name}: ${(e as Error).message}`) }
  return { added, dup, errors }
}
async function attach(id: string, points: TrackPoint[], maxHr: number | null) {
  if (points.length < 2) return; const m = derive(points, maxHr)
  await db.transaction('rw', db.activities, db.tracks, async () => { await db.tracks.put({ id, points: thin(points) }); await db.activities.where('id').equals(id).modify(a => { a.hasTrack = true; a.best = m.best; a.splits = m.splits; a.hrZones ??= m.hrZones; a.elevation ??= m.elevation }) })
}
export interface SyncResult { added: number; dup: number; ignored: number }
export async function syncProvider(s: Settings, p: 'strava' | 'garmin', history = false): Promise<SyncResult> {
  const mk = `last:${p}`; const last = (await db.meta.get(mk))?.value as number | undefined; const after = history || !last ? 0 : last - 7 * 864e5; const res: SyncResult = { added: 0, dup: 0, ignored: 0 }; const fresh: Activity[] = []
  for (let page = 0; page < (history || !last ? 40 : 5); page++) {
    const r = await call<{ activities: Incoming[]; more: boolean }>(s, p, { action: 'sync', after: Math.floor(after / 1000), page }); const x = await ingest(r.activities, p)
    res.added += x.added.length; res.dup += x.dup; res.ignored += x.ignored; fresh.push(...x.added); if (!r.more) break
  }
  await db.meta.put({ id: mk, value: Date.now() })
  // Strecken der jüngsten Einheiten nachladen, ältere erst beim Öffnen
  for (const a of fresh.sort((x, y) => y.startedAt - x.startedAt).slice(0, 8)) await loadTrack(s, a).catch(() => {})
  return res
}
export async function loadTrack(s: Settings, a: Activity): Promise<boolean> {
  if (a.source === 'strava') { const r = await call<{ points: TrackPoint[] }>(s, 'strava', { action: 'streams', id: a.externalId }); await attach(a.id, r.points.map(p => ({ ...p, t: a.startedAt + p.t * 1000 })), s.maxHr); return r.points.length > 1 }
  if (a.source === 'garmin') { const r = await call<{ zip: string }>(s, 'garmin', { action: 'file', id: a.externalId }); const b = Uint8Array.from(atob(r.zip), c => c.charCodeAt(0)); const [x] = await parseFile({ name: 'activity.zip', arrayBuffer: async () => b.buffer as ArrayBuffer }, s.maxHr); await attach(a.id, x.points, s.maxHr); return true }
  return false
}
/** Beim Öffnen der App im Hintergrund abgleichen, höchstens alle 15 Minuten */
export async function autoSync(s: Settings) {
  if (!navigator.onLine || !cloudConfig(s)) return
  try {
    if (!(await getAuth(s))) return
    const m = async (k: string) => ((await db.meta.get(k))?.value as number) ?? 0
    if (Date.now() - (await m('lastSync')) > 15 * 60e3) await syncNow(s)
    for (const p of ['garmin', 'strava'] as const) if ((await db.meta.get(`on:${p}`))?.value && Date.now() - (await m(`last:${p}`)) > 15 * 60e3) await syncProvider(s, p)
  } catch (e) { console.warn('Automatischer Abgleich nicht möglich:', explain(e)) }
}
