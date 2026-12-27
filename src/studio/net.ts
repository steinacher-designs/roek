import type { Avatar } from '../lib/avatar'
import type { Settings } from '../lib/types'
import { explain, getClient } from '../lib/cloud'
import { db } from '../lib/db'
import { store } from '../lib/signal'
import { uid } from '../lib/format'
import { cfgOf, type CItem, type Doc, type Goal, type Origin, type Place } from './model'

/* Gemeinschaft. Jede Anfrage läuft über eine Funktion am Server, die Rechte prüft. Ohne eingeschaltete Gemeinschaft wird nichts abgefragt. */
export interface Who { id: string; handle: string; name: string; avatar: Avatar | null }
export interface Rating { n: number; avg: number; s: [number, number, number, number] }
export interface NetCard { id: string; name: string; v: number; vis: 'public' | 'private'; remix: boolean; origin: Origin | null; cover: string | null; info: { desc: string; goal: Goal; level: 1 | 2 | 3; place: Place; weeks: number; days: number; color: string; min: number; muscles: string[]; gear: string[] }; at: string; changed: string; hidden: boolean; by: Who; rating: Rating | null; saves: number; starts: number; doc?: Doc; shown?: number; versions?: { v: number; note: string; at: string }[] }
export interface ColCard { id: string; name: string; desc: string; cover: string | null; open: boolean; rev: number; changed: string; by: Who; role: 'owner' | 'edit' | 'view' | null; n: number; members: number }
export interface ColFull extends ColCard { items: (CItem & { doc?: Doc | null })[]; people?: (Who & { role: string; ok: boolean })[]; comments?: { id: string; by: Who; mine: boolean; text: string; at: string }[]; log?: { by: string | null; act: string; what: string; at: string }[] }
export interface Ping { id: string; k: 'strong' | 'respect' | 'next' | 'join' | 'joined' | 'col'; by: Who; ref: string | null; text: string; seen: boolean; at: string }
export interface LiveOne extends Who { ref: string | null; program: string; unit: string; since: string; fin: string | null }
export interface Me extends Who { bio: string; header: string | null; open_: boolean; focus: string[]; activity: 'off' | 'mutual' | 'followers'; notify: boolean; saves_open: boolean; followers: number; following: number }
export interface State { me: Me | null; following: Who[]; blocks: Who[]; live: LiveOne[]; pings: Ping[]; cols: ColCard[]; invites: ColCard[]; mine: NetCard[]; saved: string[] }
export interface Profile extends Who { bio: string; header: string | null; focus: string[]; open: boolean; me: boolean; follow: boolean; followers: number; following: number; programs: NetCard[]; cols: ColCard[] }
export interface Reviews { rating: Rating | null; units: number; mine: { s: number[]; text: string; hidden: boolean } | null; rows: { id: string; by: Who; s: number[]; text: string; units: number; at: string }[] }
export interface Feed { new: NetCard[]; follow: NetCard[]; top: { ref: string; n: number; card: NetCard | null }[]; friends: { ref: string; by: string[]; card: NetCard | null }[] }

export const net = store<State | null>(null); export const netErr = store(''); const KEY = 'studio:net'
const seen = new Map<string, NetCard>(); export const netCached = (id: string) => seen.get(id); const learn = (l: (NetCard | null | undefined)[]) => l.forEach(c => { if (c) seen.set(c.id, { ...seen.get(c.id), ...c, ...(c.doc || seen.get(c.id)?.v !== c.v ? {} : { doc: seen.get(c.id)?.doc }) }) })
const DEMO = import.meta.env.VITE_DEMO === '1'
const client = async (s: Settings) => { if (DEMO) throw new Error('Die Gemeinschaft gibt es in der Demo nicht.'); const c = await getClient(s); const u = (await c?.auth.getSession())?.data.session?.user.id; if (!c || !u) throw new Error('Bitte melde dich zuerst an.'); return { c, u } }
export const hasAccount = async (s: Settings) => { try { await client(s); return true } catch { return false } }
export async function call<T = State>(s: Settings, a: string, p: Record<string, unknown> = {}): Promise<T> {
  if (!cfgOf(s.studio).community) throw new Error('Die Gemeinschaft ist ausgeschaltet.'); if (!navigator.onLine) throw new Error('Dafür brauchst du Internet.'); const { c } = await client(s)
  const { data, error } = await c.rpc('studio', { p: { a, ...p } }); if (error) throw new Error(/schema cache|does not exist/i.test(error.message) ? 'Der Server ist dafür noch nicht eingerichtet.' : explain(error)); const r = data as Record<string, unknown>
  if (r && 'me' in r && 'pings' in r) keep(r as unknown as State); const arr = (k: string) => (Array.isArray(r?.[k]) ? r[k] as never[] : []); learn([...['rows', 'mine', 'programs', 'new', 'follow'].flatMap(k => arr(k) as NetCard[]).filter(c => c?.info), ...[...arr('top'), ...arr('friends')].map(x => (x as { card: NetCard | null }).card), r?.info && r?.by ? r as unknown as NetCard : null]); return data as T
}
const keep = (n: State) => { net.set(n); netErr.set(''); void db.meta.put({ id: KEY, value: n }) }
let last = 0
export async function refresh(s: Settings, force = false) {
  if (!cfgOf(s.studio).community || DEMO) return; if (!net.get()) { const c = (await db.meta.get(KEY))?.value as State | undefined; if (c && !net.get()) net.set(c) }
  if (!navigator.onLine || (!force && Date.now() - last < 45e3)) return; last = Date.now(); try { await call(s, 'state') } catch (e) { netErr.set(explain(e)) }
}
export async function forgetNet() { net.set(null); netErr.set(''); seen.clear(); last = 0; await db.meta.delete(KEY) }

/* ---------- Bilder ---------- */
const pics = new Map<string, Promise<string>>()
export const picUrl = (s: Settings, path: string): Promise<string> => { let p = pics.get(path); if (!p) { p = client(s).then(async ({ c }) => { const { data, error } = await c.storage.from('studio').download(path); if (error || !data) throw error; return URL.createObjectURL(data) }).catch(() => { pics.delete(path); return '' }); pics.set(path, p) } return p }
export async function putPic(s: Settings, b: Blob): Promise<string> { const { c, u } = await client(s); const path = `${u}/${uid()}.jpg`; const { error } = await c.storage.from('studio').upload(path, b, { contentType: 'image/jpeg', cacheControl: '31536000' }); if (error) throw new Error(/row-level/i.test(error.message) ? 'Dein Speicher für Cover ist voll. Entferne zuerst ältere Veröffentlichungen.' : explain(error)); return path }
export async function dropAllPics(s: Settings) { const { c, u } = await client(s); const b = c.storage.from('studio'); for (let n = 0; n < 10; n++) { const { data } = await b.list(u, { limit: 100 }); if (!data?.length) return; await b.remove(data.map(f => `${u}/${f.name}`)) } }

/* ---------- Aktivität ---------- */
/** Meldet Beginn und Ende, aber nur mit Freigabe und nie für privat gestellte Einheiten */
export async function tell(s: Settings, on: boolean, x?: { ref: string | null; program: string; unit: string }, drop = false) { const c = cfgOf(s.studio); if (!s.ext.studio || !c.community || c.activity === 'off' || !navigator.onLine || DEMO) return; await call(s, 'live', { on, drop, ...x }).catch(() => {}) }
