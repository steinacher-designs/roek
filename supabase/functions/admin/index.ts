import { admin, APP_URL, Fail, json, serve, user } from '../_shared/util.ts'
import { drain } from '../_shared/pushes.ts'
import { erase } from '../_shared/erase.ts'
// Einziger Eingang zur Verwaltung. Verlangt eine Anmeldung mit Passwort, die höchstens zwölf Stunden alt ist, und eine Rolle. Hat ein Konto einen zweiten Faktor eingerichtet, ist auch der nötig.
const SESSION = 12 * 3600
// deno-lint-ignore no-explicit-any
type Any = any
const claims = (req: Request): Any => { try { return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(req.headers.get('authorization')!.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)))) } catch { return {} } }
const timed = async (name: string, f: () => Promise<boolean>) => { const t = performance.now(); let ok = false; try { ok = await f() } catch { ok = false } return { name, ok, ms: Math.round(performance.now() - t) } }
serve(async req => {
  if (req.method !== 'POST') throw new Fail('Nicht erlaubt.', 405)
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? ''; const { data: open, error: oe } = await admin.rpc('admin_open', { p_ip: ip }); if (oe) throw oe; if (!open) throw new Fail('Zu viele Versuche. Bitte warte eine Stunde.', 429)
  const deny = async (m: string, s: number) => { await admin.rpc('admin_denied', { p_ip: ip }); return new Fail(m, s) }
  let u; try { u = await user(req) } catch (e) { if (e instanceof Fail && e.status === 401) throw await deny(e.message, 401); throw e }
  const { action, p = {} } = await req.json().catch(() => ({})); if (typeof action !== 'string' || typeof p !== 'object') throw new Fail('Ungültige Anfrage.')
  const call = async (a: string, q: Any = p): Promise<Any> => { const { data, error } = await admin.rpc('admin_call', { p_actor: u.id, p_action: a, p: q }); if (error) { if (error.code === '42501') throw /Kein Zugriff/.test(error.message) ? await deny('Kein Zugriff.', 403) : new Fail(error.message, 403); if (error.code === 'P0001') throw new Fail(error.message); console.error(error); throw new Fail('Das hat nicht geklappt.', 500) } return data }
  // Vor dem zweiten Faktor gibt es nur die Auskunft, ob dieses Konto überhaupt eine Rolle hat
  if (action === 'gate') { await call('me', {}); return json({ ok: true }) }
  const c = claims(req); const at = Math.max(0, ...((c.amr ?? []) as Any[]).filter(x => ['password', 'totp', 'mfa/totp'].includes(x.method)).map(x => Number(x.timestamp) || 0))
  if (c.aal !== 'aal2' && (u.factors ?? []).some(f => f.status === 'verified')) throw new Fail('Bitte bestätige den zweiten Faktor.', 403); if (Date.now() / 1000 - at > SESSION) throw new Fail('Die Sitzung ist abgelaufen. Bitte melde dich neu an.', 401)
  const attempt = async (a: string, f: () => Promise<Any>) => { const t = await call(a); try { return (await f.call(t)) ?? {} } catch (e) { const m = String((e as Error)?.message ?? e); await call('failed', { action: a, id: p.id, error: m }); throw new Fail(/not authorized|sending|smtp/i.test(m) ? 'Der Mailversand ist für diese Adresse nicht eingerichtet. Ohne eigenen Mailserver stellt Supabase nur an das eigene Team zu.' : 'Die Aktion ist fehlgeschlagen und wurde im Protokoll vermerkt.', 502) } }
  const must = (r: { error: Any }) => { if (r.error) throw r.error }
  switch (action) {
    case 'me': { const r = await call('me'); if (r.shots?.length) await admin.storage.from('feedback').remove(r.shots); return json(r) }
    case 'user.ban': return json(await attempt(action, async () => must(await admin.auth.admin.updateUserById(p.id, { ban_duration: '876000h' }))))
    case 'user.unban': return json(await attempt(action, async () => must(await admin.auth.admin.updateUserById(p.id, { ban_duration: 'none' }))))
    case 'user.reset': return json(await attempt(action, async function (this: Any) { must(await admin.auth.resetPasswordForEmail(this.mail, { redirectTo: APP_URL })) }))
    case 'user.link': return json(await attempt(action, async function (this: Any) { const r = await admin.auth.admin.generateLink({ type: 'recovery', email: this.mail, options: { redirectTo: APP_URL } }); must(r); return { link: r.data.properties!.action_link } }))
    case 'user.delete': return json(await attempt(action, () => erase(p.id)))
    case 'feedback.shot': { const f = await call('feedback.get'); if (!f.shot) return json({ url: null }); const { data } = await admin.storage.from('feedback').createSignedUrl(f.shot, 300); return json({ url: data?.signedUrl ?? null }) }
    case 'feedback.delete': { const f = await call(action); if (f.shot) await admin.storage.from('feedback').remove([f.shot]); return json({}) }
    case 'message.publish': { await call(action); return json({ sent: p.push ? await drain() : null }) }
    case 'system': {
      const url = Deno.env.get('SUPABASE_URL')!; const db = performance.now(); const r = await call(action); const ms = Math.round(performance.now() - db); const up = (f: string) => timed(f, async () => { const x = await fetch(f, { method: 'GET', signal: AbortSignal.timeout(6000) }); await x.body?.cancel(); return x.status < 500 })
      const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
      const s = await Promise.all([timed('auth', async () => (await fetch(`${url}/auth/v1/health`, { headers: { apikey: req.headers.get('apikey') ?? key }, signal: AbortSignal.timeout(6000) })).ok), timed('storage', async () => !(await admin.storage.listBuckets()).error), up('https://personal.connectapi.garmin.com/').then(x => ({ ...x, name: 'garmin' })), up('https://www.strava.com/api/v3/athlete').then(x => ({ ...x, name: 'strava' }))])
      const has = (k: string) => !!Deno.env.get(k)
      return json({ ...r, services: [{ name: 'db', ok: true, ms }, ...s], config: { tokens: has('TOKEN_KEY') || !!key, strava: has('STRAVA_CLIENT_ID') && has('STRAVA_CLIENT_SECRET'), partner: has('GARMIN_CLIENT_ID') } })
    }
    default: return json(await call(action))
  }
})
