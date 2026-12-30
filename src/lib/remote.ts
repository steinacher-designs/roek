import { store } from './signal'
import { cloudConfig } from './cloud'
import { AUTH, db } from './db'
import type { Settings } from './types'
import { may } from './consent'

/* Verbindung zum eigenen Server beim Öffnen: Freischaltungen, Nachrichten, Wartung, Inhalte.
   Alles wird zwischengespeichert. Ohne Internet oder ohne Server gilt der letzte Stand, beim ersten Mal ist alles freigeschaltet. */
export type FlagKey = 'duo' | 'battle' | 'foryou' | 'scanner' | 'garmin' | 'strava' | 'recaps' | 'signup' | 'beta' | 'adapt' | 'adaptstrava' | 'fuel' | 'studio' | 'studiosocial' | 'combat' | 'band' | 'energy'
export interface Msg { id: string; kind: 'info' | 'update' | 'poll' | 'survey'; title: string; body: string; opts: string[]; multi: boolean; banner: boolean; at: string; fb: boolean }
export interface Remote { flags: Partial<Record<FlagKey, boolean | number>>; maintenance: string | null; content: number; beta: boolean; messages: Msg[] }
export interface Privacy { online: boolean; stats: boolean; reports: boolean; asked: number | null }
export const remote = store<Remote>({ flags: {}, maintenance: null, content: 0, beta: false, messages: [] })
export const privacy = store<Privacy>({ online: true, stats: false, reports: false, asked: null })
export const seen = store<string[]>([])
let lot = 0
const spread = (k: string) => [...k].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7)
/** Eine Prozentzahl bedeutet Testgruppe ohne Konto. Darüber entscheidet eine Zufallszahl, die das Gerät nie verlässt. */
export const flag = (k: FlagKey) => { const v = remote.get().flags[k]; return v === undefined ? true : typeof v === 'number' ? (lot + spread(k)) % 100 < v : v }
export const paused = () => remote.get().maintenance != null

const get = async <T>(id: string) => (await db.meta.get(id))?.value as T | undefined
export async function loadRemote() {
  const [r, p, s, l] = await Promise.all([get<Remote>('remote'), get<Privacy>('privacy'), get<string[]>('seen'), get<number>('lot')])
  if (l == null) { lot = Math.floor(Math.random() * 100); await db.meta.put({ id: 'lot', value: lot }) } else lot = l
  if (p) privacy.set({ ...privacy.get(), ...p }); if (s) seen.set(s); if (r) remote.set(r)
}
export const setPrivacy = async (p: Partial<Privacy>) => { const n = { ...privacy.get(), ...p }; privacy.set(n); await db.meta.put({ id: 'privacy', value: n }) }
export const markSeen = async (id: string) => { if (seen.get().includes(id)) return; const l = [...seen.get(), id].slice(-200); seen.set(l); await db.meta.put({ id: 'seen', value: l }) }
/** Zufällige Kennung nur für Antworten auf eigenes Feedback. Sie entsteht erst beim ersten Absenden. */
export async function feedbackKey(make = false): Promise<string | null> { const k = await get<string>('fbkey'); if (k || !make) return k ?? null; const n = crypto.randomUUID(); await db.meta.put({ id: 'fbkey', value: n }); return n }

const token = () => { try { const a = JSON.parse(localStorage.getItem(AUTH) ?? 'null') as { access_token?: string; expires_at?: number } | null; return a?.access_token && (a.expires_at ?? 0) > Date.now() / 1000 + 5 ? a.access_token : null } catch { return null } }
/** Schlanker Aufruf ohne die große Bibliothek, damit der Start schnell bleibt */
export async function ask<T>(s: Settings, path: string, body: unknown, o: { keepalive?: boolean; anon?: boolean } = {}): Promise<T> {
  const c = cloudConfig(s); if (!c) throw new Error('Der Server ist nicht eingerichtet.'); const t = o.anon ? null : token()
  const r = await fetch(`${c.url}${path}`, { method: 'POST', keepalive: o.keepalive, headers: { 'content-type': 'application/json', apikey: c.key, ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: JSON.stringify(body) })
  const j = await r.json().catch(() => null) as { error?: string; message?: string } | null; if (!r.ok) throw new Error(j?.error ?? j?.message ?? `Fehler ${r.status}`); return j as T
}
let at = 0
export async function pull(s: Settings, force = false) {
  if (!cloudConfig(s) || !navigator.onLine || !privacy.get().online || (!force && Date.now() - at < 10 * 60e3)) return
  at = Date.now()
  try {
    const r = await ask<Remote>(s, '/rest/v1/rpc/app_start', { p: { v: __APP_VERSION__, key: await feedbackKey(), ext: may('extra') ? Object.entries(s.ext).filter(e => e[1] && e[0] !== 'adapt' && e[0] !== 'fuel' && e[1] === true).map(e => e[0]) : null } })
    if (!r?.flags) return; remote.set(r); await db.meta.put({ id: 'remote', value: r })
    if (r.content !== ((await get<number>('content:rev')) ?? 0) || r.beta !== ((await get<boolean>('content:beta')) ?? false)) { const c = await ask<{ rev: number; items: never[] }>(s, '/rest/v1/rpc/app_content', {}); await (await import('./content')).apply(c.items); await db.meta.bulkPut([{ id: 'content:rev', value: c.rev }, { id: 'content:beta', value: r.beta }]) }
  } catch { at = 0 /* nächster Versuch beim nächsten Öffnen */ }
}
