import type { SupabaseClient, Session as Auth } from '@supabase/supabase-js'
import type { Activity, Row, Session, Settings } from './types'
import { forCloud } from './avatar'
import { flag, paused } from './remote'
import { report, track } from './usage'
import { may, syncConsent } from './consent'
import { FIELDWISE, mergeMoves, mergeRow, same, sameRow } from './merge'
import { AUTH, asRemote, db, FUEL_TABLES, remove, restricted, SYNC_TABLES, type SyncTable } from './db'
import { addDays, clock, dayKey, num } from './format'
import { isWork } from './calc'
import { findDuplicate, linkPlan, matchActivity, unlinkPlan } from './plan'
import { parseFile, sportOf, kindOf, isStrength, derive, thin } from './importers'
import type { TrackPoint } from './types'

const env = import.meta.env
export const cloudConfig = (s: Pick<Settings, 'supabaseUrl' | 'supabaseKey'>) => { if (env.VITE_DEMO === '1') return null; const url = (s.supabaseUrl || env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, ''); const key = (s.supabaseKey || env.VITE_SUPABASE_PUBLISHABLE_KEY || '').trim(); return url && key ? { url, key } : null }
let client: SupabaseClient | null = null; let sig = ''
export async function getClient(s: Pick<Settings, 'supabaseUrl' | 'supabaseKey'>): Promise<SupabaseClient | null> {
  const c = cloudConfig(s); if (!c) return null
  if (/^sb_secret_|service_role/.test(c.key) || isServiceJwt(c.key)) throw new Error('Das ist ein geheimer Schlüssel. In die App gehört nur der Publishable Key.')
  if (!client || sig !== c.url + c.key) { const { createClient } = await import('@supabase/supabase-js'); client = createClient(c.url, c.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: AUTH } }); sig = c.url + c.key }
  return client
}
const isServiceJwt = (k: string) => { try { return JSON.parse(atob(k.split('.')[1])).role === 'service_role' } catch { return false } }
export async function getAuth(s: Settings): Promise<Auth | null> { const c = await getClient(s); return c ? (await c.auth.getSession()).data.session : null }
export function explain(e: unknown): string {
  const m = String((e as Error)?.message ?? e)
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'Keine Verbindung. Prüfe dein Internet.'
  if (/Invalid login/i.test(m)) return 'E-Mail oder Passwort stimmen nicht.'
  if (/Email not confirmed/i.test(m)) return 'Bitte zuerst den Link in der Bestätigungsmail öffnen.'
  if (/already registered/i.test(m)) return 'Für diese E-Mail gibt es schon ein Konto. Melde dich an.'
  if (/not authorized|error sending|smtp/i.test(m)) return 'An diese Adresse kann der Server derzeit keine Mail senden.'
  if (/rate limit|too many|security purposes/i.test(m)) return 'Zu viele Versuche. Bitte warte ein paar Minuten.'
  if (/different from the old/i.test(m)) return 'Das ist dein bisheriges Passwort. Wähle ein neues.'
  if (/Password should|weak/i.test(m)) return 'Das Passwort ist zu kurz oder zu einfach.'
  if (/Backend|Secret|Funktion „/i.test(m)) return 'Diese Verbindung ist gerade nicht verfügbar.'
  if (/relation .*records|push_records|schema cache/i.test(m)) return 'Der Abgleich ist gerade nicht verfügbar.'
  return m
}
/** Neues Konto anlegen und gleich anmelden */
export async function register(s: Settings, email: string, password: string) {
  const c = await getClient(s); const cfg = cloudConfig(s); if (!c || !cfg) throw new Error('Der Server ist nicht eingerichtet.')
  if (!flag('signup')) throw new Error('Neue Konten sind gerade nicht möglich.')
  const r = await fetch(`${cfg.url}/functions/v1/signup`, { method: 'POST', headers: { 'content-type': 'application/json', apikey: cfg.key }, body: JSON.stringify({ email, password }) })
  if (r.status === 404) { const { data, error } = await c.auth.signUp({ email, password }); if (error) throw error; if (!data.session) throw new Error('Bestätige zuerst den Link in der Mail und melde dich dann an.'); return }
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? `Fehler ${r.status}`)
  const { error } = await c.auth.signInWithPassword({ email, password }); if (error) throw error; track('signup')
}
/** Adresse, an der Mails und Anbieter zurückkehren */
export const appUrl = () => location.href.split('#')[0]
/** Backend-Funktion aufrufen. Fehlertexte kommen aus der Funktion selbst, nichts wird simuliert. */
export async function call<T>(s: Settings, name: string, body: unknown): Promise<T> {
  const c = await getClient(s); if (!c) throw new Error('Dafür brauchst du zuerst ein Konto.')
  const { data } = await c.auth.getSession(); if (!data.session) throw new Error('Bitte melde dich zuerst an.')
  const cfg = cloudConfig(s)!; const r = await fetch(`${cfg.url}/functions/v1/${name}`, { method: 'POST', headers: { 'content-type': 'application/json', apikey: cfg.key, authorization: `Bearer ${data.session.access_token}` }, body: JSON.stringify(body) })
  const j = await r.json().catch(() => null) as { error?: string } | null
  if (!r.ok) throw new Error(r.status === 404 ? `Die Funktion „${name}“ ist noch nicht installiert. ` : j?.error ?? `Fehler ${r.status}`)
  return j as T
}

/* ---------- Synchronisierung ---------- */
export interface Remote { tbl: string; id: string; data: Record<string, unknown> | null; deleted: boolean; client_at: number; seq: number }
export interface Transport { push: (rows: Omit<Remote, 'seq'>[]) => Promise<void>; pull: (after: number, limit: number) => Promise<Remote[]> }
const PAGE = 500
/** Stand dieses Geräts vor der ersten Anmeldung, einmal je Konto. Bleibt nur auf dem Gerät. */
export const SNAPSHOT = 'before-login'
async function keepSnapshot(key: string) {
  if ((await db.meta.get(`snap:${key}`))?.value) return
  const { makeBackup } = await import('./backup'); await db.meta.put({ id: SNAPSHOT, value: { at: Date.now(), text: JSON.stringify(await makeBackup()) } }); await db.meta.put({ id: `snap:${key}`, value: Date.now() })
}
/** Erster Abgleich, und dieselbe Zeile gibt es hier wie dort mit eigenen Änderungen. Nichts davon geht verloren. */
async function reconcile(r: Remote, old: (Row & Record<string, unknown>) | undefined, preferCloud: boolean): Promise<boolean> {
  const tb = db.table(r.tbl); const cloud = { ...r.data, id: r.id } as Row & Record<string, unknown>
  // Hier gelöscht, im Konto noch da: das Konto gilt
  if (!old) { await tb.put({ ...cloud, updatedAt: r.client_at }); await db.tombstones.delete(`${r.tbl}:${r.id}`); return true }
  if (r.tbl === 'sessions' && old.status === 'active') return false
  if (sameRow(old, cloud)) { await tb.put({ ...old, updatedAt: r.client_at }); return false }
  const newer = preferCloud || r.client_at > (old.updatedAt ?? 0)
  if (FIELDWISE.has(r.tbl)) {
    const m = mergeRow(r.tbl, old, cloud, newer); if (r.tbl === 'settings') Object.assign(m, { supabaseUrl: old.supabaseUrl, supabaseKey: old.supabaseKey, onboarded: old.onboarded || cloud.onboarded })
    await tb.put({ ...m, updatedAt: Date.now() }); return true
  }
  if (r.tbl === 'templates') {
    const lost = newer ? old : cloud; const id = `${r.id}~${newer ? 'geraet' : 'konto'}`
    if (!(await tb.get(id))) await tb.put({ ...structuredClone(lost), id, name: `${lost.name} (${newer ? 'dieses Gerät' : 'Konto'})`, updatedAt: Date.now() })
  }
  if (!newer) return false
  await tb.put({ ...cloud, updatedAt: r.client_at }); return true
}
/** Frisches Gerät ohne Trainings: Der Wochenplan aus dem Konto gilt, sonst stünde jede Einheit doppelt da. Der verworfene Plan steckt in der Sicherung von vorher. */
async function oneWeek(cloud: Set<string>) {
  if (!cloud.size) return
  const gone = (await db.recurring.toArray()).filter(x => !cloud.has(x.id)).map(x => x.id)
  await asRemote(() => db.transaction('rw', db.recurring, db.plan, async () => { await db.recurring.bulkDelete(gone); await db.plan.filter(p => !!p.recurringId && gone.includes(p.recurringId) && !p.sessionId && !p.activityId).delete() }))
}
/** Einträge aus Version 2.6.15 lagen zuerst nur auf dem Gerät und werden beim ersten Abgleich nachgeholt */
const FUEL = new Set<string>(FUEL_TABLES)
/** Geräteübergreifender Abgleich je Datensatz, die jüngere Änderung gewinnt. Laufende Trainings bleiben auf dem Gerät. */
export async function sync(t: Transport, key = 'default'): Promise<{ up: number; down: number }> {
  const ck = `sync:${key}`; const known = (await db.meta.get(ck))?.value as { seq: number; pushed: number } | undefined; const st = known ?? { seq: 0, pushed: 0 }; const first = !known
  // Beim ersten Abgleich treffen zwei Bestände aufeinander. Vorher den Stand dieses Geräts sichern, dann ergänzen statt überschreiben.
  if (first) await keepSnapshot(key)
  const trained = first && ((await db.sessions.where('status').equals('done').count()) + (await db.activities.count())) > 0; const began = Date.now(); let down = 0; let up = 0; const cloudPlan = new Set<string>()
  // Kamen mit einem Update Tabellen dazu, einmal von vorn lesen. Die ältere Version hat deren Zeilen übersprungen.
  const tk = `sync:tabs:${key}`; const grown = !first && (await db.meta.get(tk))?.value !== SYNC_TABLES.length; let cur = grown ? 0 : Math.max(0, st.seq - 200); let top = st.seq
  for (;;) {
    const rows = await t.pull(cur, PAGE); if (!rows.length) break
    await asRemote(() => db.transaction('rw', [...SYNC_TABLES.map(x => db.table(x)), db.tombstones], async () => {
      for (const r of rows) {
        if (!SYNC_TABLES.includes(r.tbl as SyncTable) || r.id.startsWith('strava:')) continue
        if (first && r.tbl === 'recurring' && !r.deleted) cloudPlan.add(r.id)
        const tb = db.table(r.tbl); const old = await tb.get(r.id); const dead = await db.tombstones.get(`${r.tbl}:${r.id}`); const mine = Math.max(old?.updatedAt ?? 0, dead?.at ?? 0)
        if (first && r.data && !r.deleted && r.client_at > 1 && (old ? old.updatedAt !== 1 : dead)) { if (await reconcile(r, old, !trained)) down++; continue }
        if (first && r.deleted && old && old.updatedAt !== 1) { await tb.put({ ...old, updatedAt: Date.now() }); continue }
        if (r.client_at <= mine || (r.tbl === 'sessions' && old?.status === 'active')) continue
        if (r.deleted) { await tb.delete(r.id); await db.tombstones.put({ id: `${r.tbl}:${r.id}`, tbl: r.tbl, row: r.id, at: r.client_at }) }
        else if (r.data) {
          if (r.tbl === 'awards') { const same = await db.awards.where('key').equals(String(r.data.key)).first(); if (same && same.id !== r.id) await db.awards.delete(same.id) }
          // Zugangsdaten und Einrichtung des Geräts bleiben lokal
          const keep = r.tbl === 'settings' && old ? { supabaseUrl: old.supabaseUrl, supabaseKey: old.supabaseKey, onboarded: old.onboarded || r.data.onboarded, moves: mergeMoves(old.moves, r.data.moves as never), avatar: r.data.avatar ?? old.avatar } : {}
          await tb.put({ ...r.data, ...keep, id: r.id, updatedAt: 'moves' in keep && !same(keep.moves, r.data.moves) ? Date.now() : r.client_at }); await db.tombstones.delete(`${r.tbl}:${r.id}`)
        }
        down++
      }
    }))
    cur = Math.max(...rows.map(r => r.seq)); top = Math.max(top, cur); if (rows.length < PAGE) break
  }
  if (first && !trained) await oneWeek(cloudPlan)
  const out: Omit<Remote, 'seq'>[] = []; const fk = `sync:fuel:${key}`; const caught = !!(await db.meta.get(fk))?.value; const since = (t: string) => (FUEL.has(t) && !caught ? 0 : st.pushed)
  for (const tbl of SYNC_TABLES) for (const r of await db.table(tbl).filter(x => (x.updatedAt ?? 1) > since(tbl)).toArray()) {
    if ((tbl === 'sessions' && r.status === 'active') || restricted(tbl, r)) continue
    const data = tbl === 'settings' ? { ...r, supabaseUrl: '', supabaseKey: '', avatar: forCloud(r.avatar) } : tbl === 'scans' ? { ...r, pages: [] } : r
    out.push({ tbl, id: r.id, data, deleted: false, client_at: r.updatedAt ?? 1 })
  }
  for (const x of await db.tombstones.toArray()) if (x.at > since(x.tbl)) out.push({ tbl: x.tbl, id: x.row, data: null, deleted: true, client_at: x.at })
  for (let i = 0; i < out.length; i += 200) { await t.push(out.slice(i, i + 200)); up += Math.min(200, out.length - i) }
  // Kleine Überlappung fängt Änderungen ab, die während des Abgleichs entstanden sind
  await db.meta.put({ id: ck, value: { seq: top, pushed: began - 1000 } }); await db.meta.put({ id: tk, value: SYNC_TABLES.length }); await db.meta.put({ id: 'lastSync', value: began }); if (!caught) await db.meta.put({ id: fk, value: true })
  return { up, down }
}
let running: Promise<{ up: number; down: number }> | null = null
export async function syncNow(s: Settings) {
  if (running) return running
  running = (async () => {
    const c = await getClient(s); const a = c && (await c.auth.getSession()).data.session; if (!c || !a) throw new Error('Bitte zuerst anmelden.')
    await syncConsent()
    return sync({
      push: async rows => { const { error } = await c.rpc('push_records', { rows }); if (error) throw error },
      pull: async (after, limit) => { const { data, error } = await c.from('records').select('tbl,id,data,deleted,client_at,seq').gt('seq', after).order('seq').limit(limit); if (error) throw error; return data as Remote[] },
    }, a.user.id)
  })()
  try { return await running } finally { running = null }
}

/* ---------- Aktivitäten von außen ---------- */
export type Incoming = Omit<Partial<Activity>, 'id' | 'day'> & { externalId: string; startedAt: number; duration: number; sportRaw?: string; name: string }
const DAY = 864e5
const STRAVA_DAYS = 7
/** Je genauer und freier nutzbar die Quelle, desto höher. Bei Doppelten gewinnt die höhere. */
const RANK: Record<Activity['source'], number> = { garmin: 5, apple: 4, file: 4, live: 3, manual: 2, strava: 1 }
const FILL = ['distance', 'moving', 'avgSpeed', 'maxSpeed', 'avgHr', 'maxHr', 'hrZones', 'elevation', 'watts', 'maxWatts', 'cadence', 'kcal', 'laps', 'splits', 'best', 'kind'] as const
export interface IngestResult { added: Activity[]; dup: number; ignored: number; unsure: number }
const relink = async (from: string, to: string) => { await db.plan.filter(p => p.activityId === from).modify(p => { p.activityId = to }) }

/** Krafttraining der Uhr: Puls und Kalorien an das vorhandene Training hängen. Sätze und Gewichte bleiben unberührt. */
async function attachWatch(x: Incoming, source: Activity['source']): Promise<boolean> {
  const end = x.startedAt + x.duration * 1000
  const hit = (await db.sessions.where('status').equals('done').toArray()).filter(s => s.sport === 'strength').find(s => { const e = s.endedAt ?? s.startedAt + s.duration * 1000; return Math.min(e, end) - Math.max(s.startedAt, x.startedAt) > Math.min(s.duration * 1000, x.duration * 1000) * 0.4 })
  if (!hit) return false
  if (source !== 'strava' && hit.watch?.externalId !== x.externalId) await db.sessions.update(hit.id, { watch: { source, externalId: x.externalId, avgHr: x.avgHr ?? null, maxHr: x.maxHr ?? null, kcal: x.kcal ?? null } })
  return true
}
/** Neue Aktivitäten übernehmen, Doppeltes erkennen, passende Planeinträge verknüpfen */
export async function ingest(list: Incoming[], source: Activity['source']): Promise<IngestResult> {
  const all = await db.activities.toArray(); const gone = new Set((await db.tombstones.where('id').startsWith('activities:').toArray()).map(t => t.row)); const sent = new Set([...(await db.sessions.toArray()).map(s => s.stravaId), ...all.map(a => a.stravaId)].filter(Boolean))
  const res: IngestResult = { added: [], dup: 0, ignored: 0, unsure: 0 }; const now = Date.now()
  for (const { sportRaw, ...x } of list) {
    if (source === 'strava' && sent.has(x.externalId)) { res.dup++; continue }
    if (isStrength(sportRaw) || (x.sport as string) === 'strength') { if (!(await attachWatch({ ...x, sportRaw }, source))) res.ignored++; else res.dup++; continue }
    const a = { ...x, id: `${source}:${x.externalId}`, sport: x.sport ?? sportOf(sportRaw), kind: x.kind ?? kindOf(sportRaw), source, day: dayKey(x.startedAt), seenAt: now } as Activity
    if (gone.has(a.id)) { res.dup++; continue }
    const own = all.find(b => b.id === a.id)
    if (own) {
      // Beim Anbieter geänderte Werte übernehmen, eigene Notizen behalten
      const next = { ...own, ...Object.fromEntries(Object.entries(a).filter(([k, v]) => v != null && k !== 'id')), notes: own.notes, rating: own.rating } as Activity; Object.assign(own, next); await db.activities.put(next); res.dup++; continue
    }
    const same = all.find(b => matchActivity(a, b) === 'same')
    if (same) {
      res.dup++; const key = a.id
      if (RANK[source] > RANK[same.source] && same.source === 'strava') {
        const n: Activity = { ...a, notes: same.notes, rating: same.rating, planId: same.planId, stravaId: same.externalId, ext: [`strava:${same.externalId}`] }
        await db.transaction('rw', db.activities, db.tracks, db.plan, async () => { await db.activities.delete(same.id); await db.tracks.delete(same.id); await db.activities.put(n); await relink(same.id, n.id) }); all.splice(all.indexOf(same), 1, n)
      } else {
        // Vorhandenes bleibt führend, Lücken werden gefüllt. Aus Strava wird nur die Kennung gemerkt.
        const p: Partial<Activity> = { ext: [...new Set([...(same.ext ?? []), key])] }; if (source === 'strava') p.stravaId = a.externalId; else for (const k of FILL) if (same[k] == null && a[k] != null) (p as Record<string, unknown>)[k] = a[k]
        Object.assign(same, p); await db.activities.update(same.id, p as never)
      }
      continue
    }
    const maybe = all.find(b => matchActivity(a, b) === 'maybe'); if (maybe) { a.maybe = maybe.id; res.unsure++ }
    const kept = source === 'strava' ? ((await db.meta.get(`own:${a.id}`))?.value as Pick<Activity, 'notes' | 'rating' | 'planId'> | undefined) : undefined; if (kept) Object.assign(a, kept)
    all.push(a); res.added.push(a); await db.activities.put(a)
    if (!a.planId && !a.maybe) { const p = await linkPlan({ day: a.day, sport: a.sport, activityId: a.id, distance: a.distance, duration: a.duration }); if (p) { a.planId = p; await db.activities.update(a.id, { planId: p }) } }
  }
  return res
}
/** Unsichere Zuordnung: Der Nutzer entscheidet, ob es dieselbe Einheit ist */
export async function resolveMaybe(id: string, same: boolean) {
  const a = await db.activities.get(id); if (!a?.maybe) return; const b = await db.activities.get(a.maybe)
  if (!same || !b) { await db.activities.update(id, { maybe: null }); if (!a.planId) { const p = await linkPlan({ day: a.day, sport: a.sport, activityId: id, distance: a.distance, duration: a.duration }); if (p) await db.activities.update(id, { planId: p }) } return }
  const [keep, drop] = RANK[a.source] >= RANK[b.source] ? [a, b] : [b, a]
  const p: Partial<Activity> = { maybe: null, notes: keep.notes || drop.notes, rating: keep.rating ?? drop.rating, planId: keep.planId ?? drop.planId, ext: [...new Set([...(keep.ext ?? []), ...(drop.ext ?? []), ...(drop.externalId ? [`${drop.source}:${drop.externalId}`] : [])])] }
  if (drop.source === 'strava') p.stravaId = drop.externalId; else for (const k of FILL) if (keep[k] == null && drop[k] != null) (p as Record<string, unknown>)[k] = drop[k]
  await db.activities.update(keep.id, p as never); await relink(drop.id, keep.id); if (drop.source === 'strava') { await db.activities.delete(drop.id); await db.tracks.delete(drop.id) } else { await remove('activities', drop.id); if (await db.tracks.get(drop.id)) await remove('tracks', drop.id) }
}
export async function importFiles(files: Iterable<{ name: string; arrayBuffer: () => Promise<ArrayBuffer> }>, maxHr: number | null): Promise<{ added: Activity[]; dup: number; errors: string[] }> {
  const added: Activity[] = []; const errors: string[] = []; let dup = 0
  for (const f of files) try {
    for (const { activity: a, points } of await parseFile(f, maxHr)) {
      const same = findDuplicate(a, await db.activities.toArray()); if (same && same.source !== 'strava') { dup++; continue }
      if (same) { a.notes = same.notes; a.planId = same.planId; a.stravaId = same.externalId; await db.activities.delete(same.id); await db.tracks.delete(same.id); await relink(same.id, a.id) }
      await db.transaction('rw', db.activities, db.tracks, async () => { await db.activities.add(a); if (points.length > 1) await db.tracks.put({ id: a.id, points }) })
      if (!a.planId) { const p = await linkPlan({ day: a.day, sport: a.sport, activityId: a.id, distance: a.distance, duration: a.duration }); if (p) await db.activities.update(a.id, { planId: p }) } added.push(a)
    }
  } catch (e) { errors.push(`${f.name}: ${(e as Error).message}`) }
  return { added, dup, errors }
}
async function attach(id: string, points: TrackPoint[], maxHr: number | null) {
  if (points.length < 2) return; const m = derive(points, maxHr)
  await db.transaction('rw', db.activities, db.tracks, async () => { await db.tracks.put({ id, points: thin(points) }); await db.activities.where('id').equals(id).modify(a => { a.hasTrack = true; a.best = m.best; a.splits = m.splits; a.hrZones ??= m.hrZones; a.elevation ??= m.elevation }) })
}

/* ---------- Strava: nur kurzlebige Kopie ---------- */
async function dropStrava(l: Activity[]) {
  for (const a of l) { if (a.notes || a.rating || a.planId) await db.meta.put({ id: `own:${a.id}`, value: { notes: a.notes, rating: a.rating, planId: a.planId } }); await db.activities.delete(a.id); await db.tracks.delete(a.id) }
}
/** Was Strava sieben Tage nicht bestätigt hat, wird vom Gerät entfernt. Beim nächsten Abgleich kommt es zurück. */
export async function purgeStrava(now = Date.now()) { const l = (await db.activities.toArray()).filter(a => a.source === 'strava' && now - (a.seenAt ?? a.updatedAt ?? 0) > STRAVA_DAYS * DAY); if (l.length) await dropStrava(l); return l.length }
/** Nach dem Trennen alles entfernen, was von Strava stammt */
export async function forgetStrava() {
  const l = (await db.activities.toArray()).filter(a => a.source === 'strava'); for (const a of l) { await db.activities.delete(a.id); await db.tracks.delete(a.id); await db.plan.filter(p => p.activityId === a.id).modify(p => { p.activityId = null }) }
  await db.meta.where('id').startsWith('own:strava:').delete(); await db.meta.bulkDelete(['last:strava', 'full:strava', 'since:strava']); await db.meta.put({ id: 'on:strava', value: false }); return l.length
}

export interface SyncResult { added: number; dup: number; ignored: number; unsure: number }
const metaNum = async (k: string) => ((await db.meta.get(k))?.value as number | undefined) ?? 0
export type Provider = 'strava' | 'garmin'
export async function syncProvider(s: Settings, p: Provider, history = false): Promise<SyncResult> {
  const mk = `last:${p}`; const last = await metaNum(mk); const began = Date.now(); const res: SyncResult = { added: 0, dup: 0, ignored: 0, unsure: 0 }; const fresh: Activity[] = []
  if (p === 'strava') await purgeStrava()
  // Beim ersten Verbinden die letzten vier Wochen. Älteres holt der Nutzer ausdrücklich.
  if (history) await db.meta.put({ id: `since:${p}`, value: 1 }); let since = await metaNum(`since:${p}`); if (!since) { since = began - 28 * DAY; await db.meta.put({ id: `since:${p}`, value: since }) }
  // Strava-Kopien alle fünf Tage vollständig auffrischen, damit die Sieben-Tage-Grenze hält
  const full = history || !last || (p === 'strava' && began - (await metaNum('full:strava')) > 5 * DAY); const after = full ? since : Math.max(since, last - 7 * DAY); const seen = new Set<string>(); let whole = false
  for (let page = 0; page < 60; page++) {
    const r = await call<{ activities: Incoming[]; more: boolean }>(s, p, { action: 'sync', after: Math.floor(after / 1000), page }); r.activities.forEach(a => seen.add(a.externalId)); const x = await ingest(r.activities, p)
    res.added += x.added.length; res.dup += x.dup; res.ignored += x.ignored; res.unsure += x.unsure; fresh.push(...x.added); if (!r.more) { whole = true; break }
  }
  if (p === 'strava' && whole) { const lost = (await db.activities.toArray()).filter(a => a.source === 'strava' && a.startedAt > after + 36e5 && !seen.has(a.externalId!)); for (const a of lost) { await db.activities.delete(a.id); await db.tracks.delete(a.id); await unlinkPlan(a.id) } if (full) await db.meta.put({ id: 'full:strava', value: began }) }
  if (p === 'garmin') await syncHealth(s, full).catch(() => {})
  await db.meta.put({ id: mk, value: began })
  // Strecken der jüngsten Einheiten nachladen, ältere erst beim Öffnen
  for (const a of fresh.sort((x, y) => y.startedAt - x.startedAt).slice(0, 5)) await loadTrack(s, a).catch(() => {})
  return res
}
/** Schlaf, HRV, Ruhepuls und Schritte aus Garmin. Fehlende Werte bleiben leer. */
export async function syncHealth(s: Settings, full = false, weeks = full ? 4 : 1): Promise<number> {
  if (!may('health')) return 0
  const to = dayKey(); let n = 0
  for (let i = weeks - 1; i >= 0; i--) { const b = addDays(to, -i * 7); const r = await call<{ values: { key: string; date: string; value: number }[] }>(s, 'garmin', { action: 'health', from: addDays(b, -6), to: b, more: !!s.ext.adapt && !!s.adapt?.garmin }); if (r.values.length) await db.body.bulkPut(r.values.map(v => ({ ...v, id: `${v.key}:${v.date}`, src: 'garmin' }))); n += r.values.length }
  return n
}
/** Garmin über das Partnerprogramm: Garmin hat die Daten schon an das Backend geschickt, hier werden sie nur abgeholt */
export async function syncPartner(s: Settings): Promise<number> {
  let n = 0; for (let page = 0; page < 60; page++) { const r = await call<{ activities: Incoming[]; more: boolean }>(s, 'garmin-partner', { action: 'sync', page }); n += (await ingest(r.activities, 'garmin')).added.length; if (!r.more) break }
  const h = !may('health') ? { values: [] } : await call<{ values: { key: string; date: string; value: number }[] }>(s, 'garmin-partner', { action: 'health', more: !!s.ext.adapt && !!s.adapt?.garmin }); if (h.values.length) await db.body.bulkPut(h.values.map(v => ({ ...v, id: `${v.key}:${v.date}`, src: 'garmin' })))
  await db.meta.bulkPut([{ id: 'last:garmin', value: Date.now() }, { id: 'on:garmin-partner', value: true }]); return n
}
export async function loadTrack(s: Settings, a: Activity): Promise<boolean> {
  if (a.source === 'strava') { const r = await call<{ points: TrackPoint[] }>(s, 'strava', { action: 'streams', id: a.externalId }); await attach(a.id, r.points.map(p => ({ ...p, t: a.startedAt + p.t * 1000 })), s.maxHr); return r.points.length > 1 }
  if (a.source === 'garmin') { const r = await call<{ zip: string }>(s, 'garmin', { action: 'file', id: a.externalId }); const b = Uint8Array.from(atob(r.zip), c => c.charCodeAt(0)); const [x] = await parseFile({ name: 'activity.zip', arrayBuffer: async () => b.buffer as ArrayBuffer }, s.maxHr); await attach(a.id, x.points, s.maxHr); return true }
  return false
}
/** Neuigkeiten aus dem Strava-Webhook abholen. Kostet kein Strava-Kontingent. */
async function pollStrava(s: Settings) {
  const r = await call<{ events: { kind: string; id: string }[]; connected: boolean }>(s, 'strava', { action: 'events' }); await db.meta.put({ id: 'poll:strava', value: Date.now() })
  if (!r.connected || r.events.some(e => e.kind === 'revoked')) { await forgetStrava(); return }
  for (const e of r.events) if (e.kind === 'delete') { const a = await db.activities.get(`strava:${e.id}`); if (a) { await db.activities.delete(a.id); await db.tracks.delete(a.id); await unlinkPlan(a.id) } }
  if (r.events.some(e => e.kind !== 'delete')) await syncProvider(s, 'strava')
}

/* ---------- Eigene Trainings an Strava senden ---------- */
const local = (t: number) => { const d = new Date(t); return new Date(t - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 19) }
export function stravaText(x: Session): string { const l = x.exercises.map(e => { const w = e.sets.filter(q => q.done && isWork(q)); return w.length ? `${e.name}: ${w.map(q => (q.weight ? `${num(q.weight)} kg × ${q.reps}` : q.time ? clock(q.time) : q.dist ? `${q.dist} m` : `${q.reps} Wdh.`)).join(', ')}` : '' }).filter(Boolean); return [...l, '', 'Aufgezeichnet mit RØK'].join('\n') }
export async function sendToStrava(s: Settings, x: Session | Activity): Promise<void> {
  if (x.stravaId) return
  const ses = 'exercises' in x; if (!ses && !['manual', 'live'].includes(x.source)) throw new Error('Importierte Aktivitäten sendet RØK nicht weiter.')
  const r = await call<{ id: string }>(s, 'strava', { action: 'export', name: x.name, startLocal: local(x.startedAt), duration: x.duration, sport: ses ? 'WeightTraining' : x.sport === 'run' ? 'Run' : x.sport === 'ride' ? 'Ride' : x.kind === 'Wandern' ? 'Hike' : x.kind === 'Gehen' ? 'Walk' : x.kind === 'Schwimmen' ? 'Swim' : 'Workout', distance: ses ? null : x.distance, description: ses ? stravaText(x) : 'Aufgezeichnet mit RØK' })
  if (ses) await db.sessions.update(x.id, { stravaId: r.id }); else await db.activities.update(x.id, { stravaId: r.id })
}

let auto = false
/** Beim Öffnen der App im Hintergrund abgleichen. Meldungen gibt es dabei keine. */
export async function autoSync(s: Settings) {
  await purgeStrava(); if (auto || !navigator.onLine || !cloudConfig(s) || paused()) return
  auto = true
  try {
    if (!(await getAuth(s))) return
    if (Date.now() - (await metaNum('lastSync')) > 15 * 60e3) await syncNow(s)
    const on = async (p: string) => !!(await db.meta.get(`on:${p}`))?.value; let changed = false; const before = await db.activities.count()
    if (flag('garmin') && await on('garmin') && Date.now() - (await metaNum('last:garmin')) > 15 * 60e3) { await syncProvider(s, 'garmin'); changed = true }
    if (flag('garmin') && await on('garmin-partner') && Date.now() - (await metaNum('last:garmin')) > 15 * 60e3) { await syncPartner(s); changed = true }
    if (flag('strava') && await on('strava')) { if (Date.now() - (await metaNum('last:strava')) > 15 * 60e3) { await syncProvider(s, 'strava'); changed = true } else if (Date.now() - (await metaNum('poll:strava')) > 60e3) { await pollStrava(s); changed = true } }
    if (changed && before !== (await db.activities.count())) await (await import('./data')).checkAwards()
  } catch (e) { if (navigator.onLine) { report('sync', e); track('sync_failed') } /* nächster Versuch beim nächsten Öffnen */ } finally { auto = false }
}
