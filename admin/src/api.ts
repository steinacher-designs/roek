import { createClient } from '@supabase/supabase-js'
import { store } from '../../src/lib/signal'

const URL_ = import.meta.env.VITE_SUPABASE_URL as string; const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string
/* Eigene Anmeldung, getrennt von der App. Sie liegt nur in diesem Tab und endet mit ihm. */
export const sb = createClient(URL_, KEY, { auth: { storage: sessionStorage, storageKey: 'roek-admin', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } })
export interface Me { id: string; mail: string; level: number; role: Role }
export type Role = 'owner' | 'admin' | 'support' | 'viewer'
export type Stage = 'load' | 'login' | 'code' | 'in'
export const me = store<Me | null>(null)
export const stage = store<Stage>('load')
export const notice = store('')
export class ApiError extends Error { constructor(m: string, public status: number) { super(m) } }
/* eslint-disable @typescript-eslint/no-explicit-any */
export async function call<T = any>(action: string, p: Record<string, unknown> = {}): Promise<T> {
  const { data } = await sb.auth.getSession(); if (!data.session) { await leave('Bitte melde dich an.'); throw new ApiError('Bitte melde dich an.', 401) }
  let r: Response; try { r = await fetch(`${URL_}/functions/v1/admin`, { method: 'POST', cache: 'no-store', headers: { 'content-type': 'application/json', apikey: KEY, authorization: `Bearer ${data.session.access_token}` }, body: JSON.stringify({ action, p }) }) } catch { throw new ApiError('Keine Verbindung zum Server.', 0) }
  const j = await r.json().catch(() => null); if (r.ok) return j
  const e = new ApiError(j?.error ?? `Fehler ${r.status}`, r.status); if (r.status === 401) await leave(e.message); else if (r.status === 403 && /zweiten Faktor/.test(e.message)) stage.set('code'); throw e
}
/** Nur diesen Tab abmelden, die App auf anderen Geräten bleibt angemeldet */
export async function leave(why = '') { me.set(null); await sb.auth.signOut({ scope: 'local' }).catch(() => {}); try { sessionStorage.removeItem('roek-admin') } catch { /* gesperrt */ } notice.set(why); stage.set('login') }
/** Nach der Anmeldung: Rolle prüfen und, falls eingerichtet, den zweiten Faktor abfragen */
export async function proceed(login = false) {
  const { data } = await sb.auth.getSession(); if (!data.session) return stage.set('login')
  try { await call('gate') } catch (e) { if ((e as ApiError).status === 403) return leave('Dieses Konto hat keinen Zugriff.'); if ((e as ApiError).status !== 401) await leave((e as Error).message); return }
  const { data: a } = await sb.auth.mfa.getAuthenticatorAssuranceLevel(); if (a?.nextLevel === 'aal2' && a.currentLevel !== 'aal2') return stage.set('code'); await enter(login)
}
export async function enter(login: boolean) { me.set(await call<Me>('me', { login })); notice.set(''); stage.set('in') }
export async function boot() { try { await proceed() } catch { await leave() } }
// Nach dreißig Minuten ohne Bedienung endet die Sitzung
const IDLE = 30 * 60e3; let last = Date.now(); for (const t of ['pointerdown', 'keydown', 'wheel', 'touchstart']) addEventListener(t, () => { last = Date.now() }, { passive: true })
const idle = () => { if (stage.get() === 'in' && Date.now() - last > IDLE) void leave('Du wurdest nach 30 Minuten ohne Bedienung abgemeldet.') }
setInterval(idle, 20e3); document.addEventListener('visibilitychange', () => { if (!document.hidden) idle() })
