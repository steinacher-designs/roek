// Prüft den Eingang zur Verwaltung und das Feedback: Anmeldung, zweiter Faktor, Sitzungsdauer, Rolle, Eingaben.
// deno-lint-ignore-file no-explicit-any
Object.entries({ SUPABASE_URL: 'https://db.test', SUPABASE_SECRET_KEYS: '{"default":"sb_secret_x"}', SUPABASE_SERVICE_ROLE_KEY: 'svc', APP_URL: 'https://name.github.io/roek/' }).forEach(([k, v]) => Deno.env.set(k, v))
const J = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } })
const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/=+$/, ''); const now = () => Math.floor(Date.now() / 1000)
const tok = (sub: string, c: Record<string, unknown> = {}) => `Bearer ${b64({ alg: 'x' })}.${b64({ sub, ...c })}.sig`
const full = (sub: string, at = now() - 60) => tok(sub, { aal: 'aal2', amr: [{ method: 'password', timestamp: at }, { method: 'totp', timestamp: at }] })
const pw = (sub: string, at = now() - 60, method = 'password') => tok(sub, { aal: 'aal1', amr: [{ method, timestamp: at }] }); const mfa = new Set<string>()
const roles: Record<string, boolean> = { chef: true }; let denied = 0; const seen: any[] = []; const bans: any[] = []; let mailFails = false; const files: string[] = []
globalThis.fetch = (async (input: any, init: any = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url ?? input); const H = new Headers(init.headers); const body = typeof init.body === 'string' && init.body ? JSON.parse(init.body) : null
  if (url.pathname === '/auth/v1/user') { const p = H.get('authorization')!.split('.'); try { const id = JSON.parse(atob(p[1])).sub; return J({ id, aud: 'authenticated', factors: mfa.has(id) ? [{ id: 'f', status: 'verified', factor_type: 'totp' }] : [{ id: 'g', status: 'unverified', factor_type: 'totp' }] }) } catch { return J({ message: 'bad' }, 401) } }
  if (url.pathname.endsWith('/rpc/admin_open')) return J(denied < 20); if (url.pathname.endsWith('/rpc/admin_denied')) { denied++; return J(null) }
  if (url.pathname.endsWith('/rpc/admin_call')) { seen.push(body); if (!roles[body.p_actor]) return J({ code: '42501', message: 'Kein Zugriff.' }, 403); if (body.p_action === 'geheim') return J({ code: 'XX000', message: 'relation adm.roles kaputt' }, 500); return J(body.p_action.startsWith('user.') ? { id: body.p.id, mail: 'n@x.at' } : { ok: 1, shots: [] }) }
  if (url.pathname.endsWith('/rpc/feedback_add')) { seen.push(body); return body.p_ip === 'viel' ? J({ code: 'P0001', message: 'Zu viele Anfragen.' }, 400) : J(7) }
  if (url.pathname.startsWith('/auth/v1/admin/users/')) { bans.push(body); return J({ id: 'n' }) }
  if (url.pathname === '/auth/v1/recover') return mailFails ? J({ code: 400, error_code: 'email_address_not_authorized', msg: 'Email address not authorized' }, 400) : J({})
  if (url.pathname.startsWith('/storage/v1/object/feedback/')) { files.push(url.pathname); return J({ Key: 'x' }) }
  return J({}, 500)
}) as typeof fetch
let handler: (r: Request) => Promise<Response>; (Deno as any).serve = (h: any) => { handler = h }
const load = async (n: string) => { await import(`../functions/${n}/index.ts`); const h = handler; return async (body: unknown, auth?: string, ip = '9.9.9.9') => { const r = await h(new Request(`https://db.test/functions/v1/${n}`, { method: 'POST', headers: { 'x-forwarded-for': ip, ...(auth ? { authorization: auth } : {}) }, body: JSON.stringify(body) })); return { status: r.status, body: await r.json(), cors: r.headers.get('access-control-allow-origin') } } }
const eq = (a: unknown, b: unknown) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${JSON.stringify(a)} statt ${JSON.stringify(b)}`) }
const opt = { sanitizeOps: false, sanitizeResources: false }
Deno.test({ name: 'Admin: nur mit Passwort, eingerichtetem zweiten Faktor, frischer Sitzung und Rolle', ...opt, fn: async () => {
  const f = await load('admin'); eq((await f({ action: 'users' })).status, 401); eq((await f({ action: 'users' }, 'Bearer kaputt')).status, 401); eq(denied, 2)
  const n = seen.length; for (const t of [tok('chef'), tok('chef', { aal: 'aal2' }), pw('chef', now(), 'recovery'), pw('chef', now(), 'otp'), pw('chef', now() - 13 * 3600)]) eq((await f({ action: 'users' }, t)).status, 401);
  mfa.add('chef'); eq((await f({ action: 'users' }, pw('chef'))).status, 403); eq(seen.length, n); eq((await f({ action: 'overview' }, full('chef'))).status, 200); mfa.clear(); seen.pop(); eq((await f({ action: 'overview' }, pw('chef'))).status, 200); seen.pop()
  eq((await f({ action: 'users' }, full('chef', now() - 13 * 3600))).status, 401); eq(seen.length, n)
  eq((await f({ action: 'gate' }, tok('chef'))).body, { ok: true }); eq((await f({ action: 'gate' }, tok('nutzer'))).status, 403); eq((await f({ action: 'users' }, pw('nutzer'))).body, { error: 'Kein Zugriff.' }); eq(denied, 4)
  const r = await f({ action: 'overview' }, full('chef')); eq([r.status, r.body.ok, r.cors], [200, 1, 'https://name.github.io']); eq((await f({ action: 'geheim' }, full('chef'))).body, { error: 'Das hat nicht geklappt.' })
  eq((await f({ action: 'user.ban', p: { id: '00000000-0000-4000-8000-000000000001' } }, full('chef'))).status, 200); eq(bans.pop(), { ban_duration: '876000h' }); mailFails = true; const m = await f({ action: 'user.reset', p: { id: '00000000-0000-4000-8000-000000000001' } }, full('chef')); eq(m.status, 502); eq(m.body.error.includes('Mailversand'), true); eq(seen.at(-1).p_action, 'failed')
  denied = 20; eq((await f({ action: 'overview' }, full('chef'))).status, 429); denied = 0
} })
Deno.test({ name: 'Feedback: ohne Konto, geprüfte Eingaben, nur echte Bilder, Bremse', ...opt, fn: async () => {
  const f = await load('feedback'); const b = { id: crypto.randomUUID(), key: crypto.randomUUID(), kind: 'bug', title: 'T', body: 'Text dazu' }; const n = seen.length
  eq((await f({ ...b, id: 'x' })).status, 400); eq((await f({ ...b, kind: 'spam' })).status, 400); eq((await f({ ...b, body: '' })).status, 400); eq((await f({ ...b, kind: 'rating', rating: 9 })).status, 400); eq((await f({ ...b, shot: btoa('<svg onload=1>') })).status, 400); eq((await f({ ...b, web: 'http' })).body, { ok: true }); eq(seen.length, n)
  eq((await f({ ...b, shot: btoa(String.fromCharCode(0xff, 0xd8, 0xff, 0xe0)) })).body, { ok: true }); eq(files.length, 1); eq(seen.at(-1).p_user, null); await f(b, tok('nutzer')); eq(seen.at(-1).p_user, 'nutzer'); eq((await f(b, undefined, 'viel')).status, 429)
} })
