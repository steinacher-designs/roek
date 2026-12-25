import { createClient, type SupabaseClient, type User } from 'jsr:@supabase/supabase-js@2'

const env = (k: string) => Deno.env.get(k) ?? ''
const named = (k: string) => { try { return JSON.parse(env(k)).default as string } catch { return '' } }
export const admin: SupabaseClient = createClient(env('SUPABASE_URL'), named('SUPABASE_SECRET_KEYS') || env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } })

/** Adresse der App ohne Raute, z. B. https://name.github.io/roek/ */
export const APP_URL = env('APP_URL') || 'https://steinacher-designs.github.io/roek/'
const origin = (() => { try { return new URL(APP_URL).origin } catch { return '' } })()
export const cors = { 'access-control-allow-origin': origin || 'null', 'access-control-allow-headers': 'authorization, apikey, content-type', 'access-control-allow-methods': 'POST, OPTIONS', vary: 'origin' }
export const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'content-type': 'application/json' } })
export class Fail extends Error { constructor(m: string, public status = 400) { super(m) } }
/** Schlüssel für gespeicherte Zugänge: eigenes Secret TOKEN_KEY oder, wenn keines gesetzt ist, vom geheimen Serverschlüssel des Projekts abgeleitet. */
export const TOKEN_KEY = env('TOKEN_KEY') || env('SUPABASE_SERVICE_ROLE_KEY')
export const need = (k: string) => { const v = env(k); if (!v) throw new Fail(`Im Backend fehlt das Secret ${k}. Siehe Anleitung.`, 503); return v }

export async function user(req: Request): Promise<User> {
  const t = req.headers.get('authorization')?.replace(/^Bearer /i, ''); if (!t) throw new Fail('Nicht angemeldet.', 401)
  const { data, error } = await admin.auth.getUser(t); if (error || !data.user) throw new Fail('Die Anmeldung ist abgelaufen.', 401)
  return data.user
}
export const serve = (h: (req: Request) => Promise<Response>) => Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors })
  try { return await h(req) } catch (e) { if (e instanceof Fail) return json({ error: e.message }, e.status); console.error(e); return json({ error: 'Unerwarteter Fehler im Backend.' }, 500) }
})

/* Zugangsdaten verschlüsselt ablegen (AES-GCM, Schlüssel liegt nur auf dem Server) */
const key = async () => crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', new TextEncoder().encode(TOKEN_KEY || need('TOKEN_KEY'))), 'AES-GCM', false, ['encrypt', 'decrypt'])
export const b64 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s) }
const unb64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0))
async function seal(v: unknown) { const iv = crypto.getRandomValues(new Uint8Array(12)); const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(), new TextEncoder().encode(JSON.stringify(v)))); return `${b64(iv)}.${b64(c)}` }
async function open<T>(s: string): Promise<T> { const [iv, c] = s.split('.').map(unb64); return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await key(), c))) }
export async function saveToken(user_id: string, provider: string, secret: unknown, o: { external_id?: string | null; expires_at?: string | null } = {}) {
  const { error } = await admin.from('external_tokens').upsert({ user_id, provider, secret: await seal(secret), updated_at: new Date().toISOString(), ...o }); if (error) throw error
}
export async function loadToken<T>(user_id: string, provider: string): Promise<{ secret: T; expires_at: string | null; external_id: string | null; updated_at: string } | null> {
  const { data, error } = await admin.from('external_tokens').select('secret,expires_at,external_id,updated_at').eq('user_id', user_id).eq('provider', provider).maybeSingle(); if (error) throw error
  return data ? { ...data, secret: await open<T>(data.secret) } : null
}
export const dropToken = async (user_id: string, provider: string) => { const { error } = await admin.from('external_tokens').delete().eq('user_id', user_id).eq('provider', provider); if (error) throw error }

/* Einmaliger, zehn Minuten gültiger Zustand gegen untergeschobene OAuth-Antworten */
export async function newState(user_id: string, verifier?: string) { const state = b64(crypto.getRandomValues(new Uint8Array(24))).replace(/[+/=]/g, ''); await admin.from('oauth_states').delete().lt('created_at', new Date(Date.now() - 6e5).toISOString()); const { error } = await admin.from('oauth_states').insert({ state, user_id, verifier }); if (error) throw error; return state }
export async function takeState(state: string | null) { if (!state) return null; const { data } = await admin.from('oauth_states').delete().eq('state', state).gt('created_at', new Date(Date.now() - 6e5).toISOString()).select('user_id,verifier').maybeSingle(); return data }
export const toApp = (q: string) => Response.redirect(`${APP_URL.replace(/#.*$/, '')}#/verbindungen?${q}`, 302)
export const fnUrl = (n: string) => `${env('SUPABASE_URL')}/functions/v1/${n}`
