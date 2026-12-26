import type { Avatar } from './avatar'
import type { Exercise, Session, Settings, Template, TemplateItem } from './types'
import { cloudConfig, explain, getClient, syncNow } from './cloud'
import { db } from './db'
import { store } from '../ui/store'
import { flag, paused } from './remote'
import { track } from './usage'
import { isWork, sessionStats } from './calc'
import { records } from './stats'
import { kg, uid, unitFor } from './format'

/* DUO, BATTLE und FOR YOU. Alles Gemeinsame entscheidet der Server, die App zeigt nur an. */
export interface Person { id: string; name: string; avatar: Avatar | null }
export type Share = Partial<Record<'sessions' | 'volume' | 'records' | 'weights', boolean>>
export interface Tally { sessions: number | null; sec: number | null; volume: number | null; records: number | null }
export type GoalKind = 'sessions' | 'volume' | 'records' | 'joint'
export interface Goal { id: string; kind: GoalKind; target: number; title: string; from: string; to: string | null; done: string | null; mine: number; theirs: number; sum: number }
export interface LiveSummary { sec: number; sets: number; reps: number; exercises: number; volume: number | null; records: number | null }
export interface LiveData { ex: { id: string; name: string; done: number; total: number; last?: string }[]; now?: string | null; rest?: boolean }
export interface Live { id: string; name: string; host: boolean; alternate: boolean; status: 'invited' | 'active' | 'ended'; plan?: PlanEx[]; created: string; mine: { session: string | null; summary: LiveSummary | null; done: string | null } | null; theirs: { data: LiveData | null; summary: LiveSummary | null; done: string | null; at: string } | null }
export type Cat = 'plan' | 'power' | 'records' | 'goal' | 'streak'
export interface Score { total: number; cats: Partial<Record<Cat, { p: number; have?: number; want?: number; gap?: number }>> }
export type PGoal = { type: 'weight'; ex: string; name: string; target: number } | { type: 'sessions'; target: number }
export interface Battle { id: string; name: string; days: number; startOn: string; start: string | null; end: string | null; cats: Cat[]; nopower: boolean; stake: string; status: 'open' | 'asked' | 'active' | 'done'; mineMade: boolean; other: Person | null; goal: PGoal | null; otherGoal: PGoal | null; my: Score | null; their: Score | null; won: 'win' | 'lose' | 'draw' | null; seen: boolean; doneAt: string | null; code: string | null; rematch: string | null; week: number | null }
export type CondT = 'weight' | 'reps' | 'record' | 'award' | 'goal' | 'count' | 'next' | 'comeback' | 'joint' | 'date' | 'birthday' | 'anniversary' | 'win' | 'lose' | 'draw' | 'any' | 'half' | 'points'
export interface Cond { t: CondT; ex?: string | null; name?: string; kg?: number | null; reps?: number; n?: number; days?: number; date?: string; goal?: string }
export type NoteKind = 'text' | 'photo' | 'audio' | 'video' | 'voucher'
export interface Note { id: string; mine: boolean; other: Person | null; duo: string | null; battle: string | null; battleName: string | null; vis: 'surprise' | 'sealed'; created: string; unlocked: string | null; opened: string | null; kind?: NoteKind; body?: { text?: string; title?: string; color?: string }; media?: string | null; mediaType?: string | null; cond?: Cond; hide?: boolean; reached?: { at: string; sid?: string; kg?: number; reps?: number; n?: number; name?: string } | null; progress?: { v: number; of: number } | null }
export interface DuoState { id: string; since: string; other: Person; otherShare: Share; joint: { n: number; sec: number; volume: number | null }; mine: Tally; theirs: Tally; milestones: { name: string; kg: number; at: string }[] | null; goals: Goal[]; live: Live | null; past: Live[] }
export interface Social { me: Person & { share: Share; push: boolean }; invite: { code: string; expires: string; claimed: Person | null } | null; waiting: Person | null; blocks: { id: string; name: string }[]; battles: Battle[]; notes: Note[]; duo?: DuoState; error?: string; battle?: string; live?: string; kind?: string }

export const social = store<Social | null>(null)
/** Warum gerade nichts Aktuelles da ist */
export const socialErr = store<string>('')
/** Eingeschaltet und für dieses Gerät freigegeben */
export const extOn = (s: Settings) => ({ ...s.ext, duo: s.ext.duo && flag('duo'), battle: s.ext.battle && flag('battle'), foryou: s.ext.foryou && flag('foryou') })
export const socialOn = (s: Settings) => { const e = extOn(s); return e.duo || e.battle || e.foryou }
const DEMO = import.meta.env.VITE_DEMO === '1'
/** In der Demo läuft dieselbe Logik im Browser, mit einem Testpartner statt eines Servers */
const client = async (s: Settings) => (import.meta.env.VITE_DEMO === '1' ? (await import('./duodemo')).client() as unknown as Awaited<ReturnType<typeof getClient>> : getClient(s))
const tz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone } catch { return 'Europe/Vienna' } }
const CACHE = 'social'
const keep = (n: Social | null) => { if (n && 'me' in n) { social.set(n); void db.meta.put({ id: CACHE, value: n }) } return n }
export async function loadSocial() { const c = (await db.meta.get(CACHE))?.value as Social | undefined; if (c && !social.get()) social.set(c) }
export async function forgetSocial() { social.set(null); await db.meta.bulkDelete([CACHE, 'social:me', 'social:queue']) }

export async function rpc<T = Social>(s: Settings, fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const c = await client(s); if (!c || !(await c.auth.getSession()).data.session) throw new Error('Bitte melde dich zuerst an.')
  const { data, error } = await c.rpc(fn, args); if (error) throw new Error(/schema cache|does not exist/i.test(error.message) ? 'Der Server ist dafür noch nicht eingerichtet.' : explain(error)); return data as T
}
/** Aktion ausführen und den neuen Stand übernehmen */
export async function act(s: Settings, fn: string, args: Record<string, unknown> = {}): Promise<Social> {
  const r = await rpc(s, fn, args); if (r?.error) throw new Error(r.error); if (fn === 'battle_create') track('battle_start'); else if (fn === 'note_save') track('foryou_used'); keep(r); void nudge(s); return r
}
/** Wartende Hinweise an die andere Person losschicken. Klappt das nicht, sieht sie es beim nächsten Öffnen. */
async function nudge(s: Settings) {
  if (DEMO) return
  const cfg = cloudConfig(s); const c = await getClient(s); const t = (await c?.auth.getSession())?.data.session?.access_token; if (!cfg || !t) return
  await fetch(`${cfg.url}/functions/v1/push`, { method: 'POST', headers: { 'content-type': 'application/json', apikey: cfg.key, authorization: `Bearer ${t}` }, body: '{"action":"send"}' }).catch(() => {})
}
export const signedIn = async (s: Settings) => { try { const c = await client(s); return !!(await c?.auth.getSession())?.data.session } catch { return false } }
export const profileOf = (s: Settings) => ({ name: s.name.trim().split(/\s+/)[0] || '', avatar: s.avatar && s.avatar.k !== 'none' ? { ...s.avatar, sync: undefined } : { k: 'mono', color: s.appearance.accent, tex: 'none', text: '' } })

let busy: Promise<void> | null = null
/** Eigene Trainings sichern, dann den gemeinsamen Stand holen. Der Server prüft dabei Ziele, Battles und Nachrichten. */
export function tick(s: Settings, full = false): Promise<void> {
  if (busy) return full ? busy.then(() => tick(s, true)) : busy
  busy = (async () => {
    if (!socialOn(s) || paused() || (!DEMO && (!cloudConfig(s) || !navigator.onLine))) return; if (!(await signedIn(s))) { if (social.get()) await forgetSocial(); return }
    try {
      if (full && !DEMO) await syncNow(s)
      await flush(s); const me = JSON.stringify(profileOf(s)); const known = (await db.meta.get('social:me'))?.value
      const full2 = () => rpc(s, 'social_profile', { p: { ...profileOf(s), tz: tz() } }); let n = known !== me && s.name ? await full2() : await rpc<Social | null>(s, 'social_tick', { p: { tz: tz() } }); if (!n && s.name) n = await full2()
      if (known !== me && s.name) await db.meta.put({ id: 'social:me', value: me }); keep(n); socialErr.set('')
    } catch (e) { socialErr.set(explain(e)) }
  })().finally(() => { busy = null }); return busy
}

/* ---------- Gemeinsames Training ---------- */
type Job = { fn: string; args: Record<string, unknown> }
/** Ohne Netz merken und später nachholen, zum Beispiel das Ende eines gemeinsamen Trainings */
export async function later(s: Settings, fn: string, args: Record<string, unknown>) { const l = ((await db.meta.get('social:queue'))?.value as Job[] | undefined) ?? []; await db.meta.put({ id: 'social:queue', value: [...l, { fn, args }] }); void tick(s) }
async function flush(s: Settings) { const l = ((await db.meta.get('social:queue'))?.value as Job[] | undefined) ?? []; while (l.length) { await rpc(s, l[0].fn, l[0].args); l.shift(); await db.meta.put({ id: 'social:queue', value: l }) } }

export type PlanEx = Pick<Exercise, 'kind' | 'unilateral' | 'primary' | 'secondary' | 'equipment'> & { id: string; name: string; en?: string; superset?: string | null; sets: { type: TemplateItem['sets'][0]['type']; repMin?: number; repMax?: number; time?: number; dist?: number }[] }
const setOf = (x: { type: PlanEx['sets'][0]['type']; repMin?: number | null; repMax?: number | null; time?: number | null; dist?: number | null }) => ({ type: x.type, ...(x.repMin ? { repMin: x.repMin } : {}), ...(x.repMax ? { repMax: x.repMax } : {}), ...(x.time ? { time: x.time } : {}), ...(x.dist ? { dist: x.dist } : {}) })
/** Übungen und Sätze ohne Gewichte */
export const planOf = (t: Pick<Template, 'items'>, ex: Map<string, Exercise>): PlanEx[] => t.items.flatMap(i => { const e = ex.get(i.exerciseId); return e ? [{ id: e.id, name: e.de, en: e.en, kind: e.kind, unilateral: e.unilateral, primary: e.primary, secondary: e.secondary, equipment: e.equipment, superset: i.superset ?? null, sets: i.sets.map(setOf) }] : [] })
export const planOfSession = (s: Session): PlanEx[] => s.exercises.map(e => ({ id: e.exerciseId, name: e.name, kind: e.kind, unilateral: e.unilateral, primary: e.primary, secondary: e.secondary, equipment: e.equipment, superset: e.superset ?? null, sets: e.sets.filter(isWork).map(setOf) }))
/** Übungen der anderen Person zuordnen. Unbekannte eigene Übungen werden angelegt, damit nichts fehlt. */
export async function itemsFrom(plan: PlanEx[], list: Exercise[]): Promise<TemplateItem[]> {
  const out: TemplateItem[] = []
  for (const p of plan) {
    let e = list.find(x => x.id === p.id) ?? list.find(x => x.de.toLowerCase() === p.name.toLowerCase())
    if (!e) { e = { id: uid(), de: p.name, en: p.en ?? '', kind: p.kind, unilateral: p.unilateral, primary: p.primary, secondary: p.secondary, equipment: p.equipment, desc: '', custom: true }; await db.exercises.add(e); list = [...list, e] }
    out.push({ id: uid(), exerciseId: e.id, superset: p.superset ?? null, sets: p.sets.map(x => ({ ...x, id: uid() })) } as TemplateItem)
  }
  return out
}
export const liveData = (s: Session): LiveData => ({ now: s.focus ? s.exercises.find(e => e.id === s.focus)?.exerciseId ?? null : null, rest: !!s.rest && !s.rest.fired, ex: s.exercises.map(e => { const w = e.sets.filter(isWork); const d = w.filter(x => x.done); const l = d[d.length - 1]; return { id: e.exerciseId, name: e.name, done: d.length, total: w.length, ...(l && e.kind === 'weight' && l.weight != null ? { last: `${kg(l.weight, unitFor(e.exerciseId))} × ${l.reps}` } : {}) } }) })
/** Wer ist dran? Nur bei gleicher Übung: Wer weniger Sätze hat, beginnt, bei Gleichstand die einladende Person. */
export function turnOf(mine: LiveData, theirs: LiveData | null | undefined, host: boolean): 'me' | 'you' | null {
  const a = mine.ex.find(x => x.id === mine.now); const b = theirs?.ex?.find(x => x.id === mine.now); if (!a || !b || theirs?.now !== mine.now || (a.done >= a.total && b.done >= b.total)) return null
  if (a.done >= a.total) return 'you'; if (b.done >= b.total) return 'me'; return a.done < b.done ? 'me' : a.done > b.done ? 'you' : host ? 'me' : 'you'
}
export function summaryOf(s: Session, all: Session[], bw: boolean): LiveSummary { const st = sessionStats(s, bw); return { sec: s.duration, sets: st.work, reps: st.reps, exercises: st.exercises, volume: Math.round(st.workVolume), records: records([...all.filter(x => x.id !== s.id), s]).filter(r => r.sessionId === s.id).length } }

/* ---------- Medien ---------- */
export const MAX_MB = 30
/** Ortsangabe in Handyvideos unlesbar machen. Die Länge bleibt gleich, das Video bleibt abspielbar. */
export function stripPlace(b: Uint8Array): Uint8Array { const o = new Uint8Array(b); let t = ''; const N = 1 << 20; for (let i = 0; i < o.length; i += N - 64) { t = new TextDecoder('latin1').decode(o.subarray(i, i + N)); for (const m of t.matchAll(/[+-]\d{2}\.\d{3,6}[+-]\d{3}\.\d{3,6}(?:[+-]\d{1,5}(?:\.\d{1,4})?)?\//g)) for (let k = 0; k < m[0].length; k++) if (/\d/.test(m[0][k])) o[i + m.index + k] = 48 } return o }
export async function upload(s: Settings, note: string, f: Blob, ext: string): Promise<string> {
  if (f.size > MAX_MB * 1024 * 1024) throw new Error(`Die Datei ist zu groß. Bis ${MAX_MB} MB sind möglich.`)
  const c = (await client(s))!; const u = (await c.auth.getSession()).data.session?.user.id; if (!u) throw new Error('Bitte melde dich zuerst an.'); const path = `${u}/${note}/${uid()}.${ext}`
  const { error } = await c.storage.from('for-you').upload(path, f, { contentType: f.type.split(';')[0], cacheControl: '3600' }); if (error) throw new Error(/row-level/i.test(error.message) ? 'Dein Speicher für Nachrichten ist voll. Lösch zuerst ältere Dateien.' : explain(error)); return path
}
export async function dropMedia(s: Settings, path?: string | null) { if (path) await (await client(s))?.storage.from('for-you').remove([path]).catch(() => {}) }
export async function fetchMedia(s: Settings, path: string): Promise<Blob> { const { data, error } = await (await client(s))!.storage.from('for-you').download(path); if (error || !data) throw new Error('Die Datei lässt sich gerade nicht laden.'); return data }

/* ---------- Hinweise aufs Gerät ---------- */
export const pushable = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
export async function pushOn(s: Settings) {
  if (DEMO) throw new Error('Hinweise gibt es in der Demo nicht.')
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Hinweise sind für RØK in den Einstellungen des Geräts ausgeschaltet.')
  const cfg = cloudConfig(s)!; const c = (await getClient(s))!; const t = (await c.auth.getSession()).data.session?.access_token; const r = await fetch(`${cfg.url}/functions/v1/push`, { method: 'POST', headers: { 'content-type': 'application/json', apikey: cfg.key, authorization: `Bearer ${t}` }, body: '{"action":"key"}' }); if (!r.ok) throw new Error('Hinweise sind gerade nicht verfügbar.')
  const key = Uint8Array.from(atob((await r.json()).key.replace(/-/g, '+').replace(/_/g, '/')), x => x.charCodeAt(0)); const reg = await navigator.serviceWorker.ready; const p = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })); const j = p.toJSON()
  await rpc(s, 'push_save', { p: { endpoint: j.endpoint, p256dh: j.keys!.p256dh, auth: j.keys!.auth } }); await tick(s)
}
export async function pushOff(s: Settings) { await (await (await navigator.serviceWorker?.getRegistration())?.pushManager.getSubscription())?.unsubscribe(); await rpc(s, 'push_drop'); await tick(s) }
/** Gibt es etwas, das auf mich wartet? */
export const pending = (s: Social | null, e: Settings['ext']) => !!s && ((e.duo && (!!s.invite?.claimed || (s.duo?.live?.status === 'invited' && !s.duo.live.host))) || (e.battle && s.battles.some(b => (b.status === 'asked' && !b.mineMade) || (b.status === 'done' && !b.seen))) || (e.foryou && s.notes.some(n => !n.mine && n.unlocked && !n.opened)))
