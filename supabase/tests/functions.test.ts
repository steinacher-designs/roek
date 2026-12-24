// Prüft die Backend-Funktionen gegen nachgebildete Antworten von Supabase, Garmin, Strava und Bilddienst.
// Start: deno test --allow-env --allow-net --allow-read --allow-import supabase/tests
// deno-lint-ignore-file no-explicit-any
const UID = '00000000-0000-0000-0000-00000000000a'
Object.entries({ SUPABASE_URL: 'https://db.test', SUPABASE_SECRET_KEYS: '{"default":"sb_secret_x"}', TOKEN_KEY: 'k'.repeat(40), APP_URL: 'https://name.github.io/roek/', STRAVA_CLIENT_ID: '1', STRAVA_CLIENT_SECRET: 'geheim', GARMIN_CLIENT_ID: 'g', GARMIN_CLIENT_SECRET: 'gs', GARMIN_PUSH_SECRET: 'push', SCAN_API_KEY: 'a' }).forEach(([k, v]) => Deno.env.set(k, v))
const tables: Record<string, any[]> = { external_tokens: [], oauth_states: [], incoming_activities: [] }; const calls: { url: string; init: any }[] = []; let quota = true; let stravaExpired = false
const J = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } })
globalThis.fetch = (async (input: any, init: any = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url ?? input); const method = init.method ?? 'GET'; const H = new Headers(init.headers); calls.push({ url: url.href, init })
  if (url.host === 'db.test') {
    if (url.pathname === '/auth/v1/user') return H.get('authorization') === 'Bearer gut' ? J({ id: UID, aud: 'authenticated' }) : J({ message: 'bad jwt' }, 401)
    if (url.pathname.endsWith('/rpc/use_scan_pages')) return J(quota)
    if (url.pathname.startsWith('/auth/v1/admin/users')) return J({})
    const t = tables[url.pathname.split('/').pop()!]; const f = [...url.searchParams].filter(([, v]) => v.startsWith('eq.')); const hit = (r: any) => f.every(([k, v]) => String(r[k]) === v.slice(3)); const one = H.get('accept')?.includes('pgrst.object')
    if (method === 'POST') { const b = JSON.parse(init.body); const l = Array.isArray(b) ? b : [b]; for (const r of l) { r.created_at ??= new Date().toISOString(); const i = t.findIndex(x => x.user_id === r.user_id && (r.provider ? x.provider === r.provider : r.id ? x.id === r.id : x.state === r.state)); if (i >= 0) t[i] = { ...t[i], ...r }; else t.push(r) } return new Response(null, { status: 201 }) }
    const m = f.length ? t.filter(hit) : method === 'DELETE' ? [] : t; if (method === 'DELETE') m.forEach(x => t.splice(t.indexOf(x), 1)); return J(one ? m[0] ?? null : m)
  }
  if (url.href.includes('personal-api-key/token')) return H.get('authorization') === 'ApiKey meinschluessel' ? new Response('jwt.garmin.token') : new Response('', { status: 401 })
  if (url.pathname.endsWith('/search/activities')) return J([{ activityId: 7, activityName: 'Wien Lauf', startTimeGMT: '2026-12-01 07:00:00', activityType: { typeKey: 'running' }, distance: 10012.3, duration: 3000.5, averageHR: 150, hrTimeInZone_1: 60 }])
  if (url.pathname.includes('/download-service/')) return new Response(new Uint8Array([80, 75, 3, 4]))
  if (url.href === 'https://www.strava.com/oauth/token') { const p = new URLSearchParams(init.body); return p.get('grant_type') === 'refresh_token' ? J({ access_token: 'neu', refresh_token: 'r2', expires_at: Date.now() / 1000 + 21600 }) : J({ access_token: 'alt', refresh_token: 'r1', expires_at: Date.now() / 1000 + (stravaExpired ? 1 : 21600), athlete: { id: 5, firstname: 'Max' } }) }
  if (url.pathname.endsWith('/athlete/activities')) return J([{ id: 9, id_str: '9', name: 'Runde', sport_type: 'Ride', start_date: '2026-12-01T07:00:00Z', distance: 40000, elapsed_time: 5000, moving_time: 4800, average_speed: 8.3 }])
  if (url.href === 'https://www.strava.com/oauth/revoke') return J({})
  if (url.host === 'example.com') return J({ stop_reason: 'end_turn', content: [{ type: 'text', text: '{"trainings":[]}' }] })
  if (url.href.includes('di-oauth2-service')) return J({ access_token: 'p', refresh_token: 'pr', expires_in: 86400 })
  if (url.href.endsWith('/user/id')) return J({ userId: 'gu1' })
  return new Response('unerwartet: ' + url.href, { status: 500 })
}) as typeof fetch
let handler: (r: Request) => Promise<Response>; (Deno as any).serve = (h: any) => { handler = h }
const load = async (n: string) => { await import(`../functions/${n}/index.ts`); const h = handler; return { post: async (body: unknown, auth = 'Bearer gut') => { const r = await h(new Request(`https://db.test/functions/v1/${n}`, { method: 'POST', headers: { authorization: auth }, body: JSON.stringify(body) })); return { status: r.status, body: await r.json() } }, raw: (u: string, i?: RequestInit) => h(new Request(`https://db.test/functions/v1/${n}${u}`, i)) } }
const eq = (a: unknown, b: unknown) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${JSON.stringify(a)} statt ${JSON.stringify(b)}`) }
const opt = { sanitizeOps: false, sanitizeResources: false }

Deno.test({ name: 'Garmin: verbinden, verschlüsselt speichern, abgleichen, Datei, trennen', ...opt, fn: async () => {
  const f = await load('garmin'); eq((await f.post({ action: 'status' }, 'Bearer schlecht')).status, 401); eq((await f.post({ action: 'connect', key: 'falscherschluessel' })).status, 409); eq(tables.external_tokens.length, 0)
  eq((await f.post({ action: 'connect', key: 'meinschluessel' })).body, { ok: true }); if (JSON.stringify(tables.external_tokens).includes('meinschluessel')) throw new Error('Schlüssel liegt im Klartext')
  const s = await f.post({ action: 'sync', page: 0, after: 1764547200 }); eq(s.body.activities[0].externalId, '7'); eq(s.body.activities[0].startedAt, Date.UTC(2026, 11, 1, 7)); eq(s.body.activities[0].distance, 10012); eq(s.body.more, false); if (!calls.some(c => c.url.includes('startDate=2025-12-01'))) throw new Error('startDate fehlt')
  eq((await f.post({ action: 'file', id: '7' })).body.zip, 'UEsDBA=='); eq((await f.post({ action: 'file', id: '../x' })).status, 400); await f.post({ action: 'disconnect' }); eq((await f.post({ action: 'sync' })).status, 409)
} })
Deno.test({ name: 'Strava: OAuth mit Zustand, Erneuerung des Tokens, Widerruf', ...opt, fn: async () => {
  const f = await load('strava'); const u = new URL((await f.post({ action: 'start' })).body.url); eq(u.searchParams.get('scope'), 'read,activity:read_all'); const st = u.searchParams.get('state')!; stravaExpired = true
  eq((await f.raw('?state=gefaelscht&code=1&scope=activity:read_all')).headers.get('location'), 'https://name.github.io/roek/#/verbindungen?strava=abgelaufen')
  eq((await f.raw(`?state=${st}&code=1&scope=read,activity:read_all`)).headers.get('location'), 'https://name.github.io/roek/#/verbindungen?strava=ok'); eq((await f.raw(`?state=${st}&code=1&scope=activity:read_all`)).headers.get('location')?.endsWith('abgelaufen'), true)
  const s = await f.post({ action: 'sync', page: 0 }); eq(s.body.activities[0].distance, 40000); const c = calls.filter(x => x.url.includes('/athlete/activities')).pop()!; eq(new Headers(c.init.headers).get('authorization'), 'Bearer neu'); eq((await f.post({ action: 'disconnect' })).body.revoked, true); eq((await f.post({ action: 'status' })).body.connected, false)
} })
Deno.test({ name: 'Garmin-Partner: PKCE, Push nur mit Geheimnis', ...opt, fn: async () => {
  const f = await load('garmin-partner'); const u = new URL((await f.post({ action: 'start' })).body.url); eq(u.searchParams.get('code_challenge_method'), 'S256'); eq((await f.raw(`?state=${u.searchParams.get('state')}&code=1`)).headers.get('location')?.endsWith('garmin=ok'), true)
  const push = (k: string) => f.raw(`?push=${k}`, { method: 'POST', body: JSON.stringify({ activities: [{ userId: 'gu1', activityId: 3, activityType: 'RUNNING', startTimeInSeconds: 1, durationInSeconds: 60, distanceInMeters: 200 }] }) }); eq((await push('falsch')).status, 403); eq((await push('push')).status, 200); eq((await f.post({ action: 'sync' })).body.activities[0].distance, 200)
} })
Deno.test({ name: 'Scanner: Zustimmung, Tageslimit, Eingabeprüfung', ...opt, fn: async () => {
  const f = await load('scan'); eq((await f.post({ images: ['QUJD'] })).status, 403); eq((await f.post({ consent: true, images: ['<b>'] })).status, 400); eq((await f.post({ consent: true, images: ['QUJD'] })).body, { trainings: [] }); quota = false; eq((await f.post({ consent: true, images: ['QUJD'] })).status, 429)
  const c = JSON.parse(calls.filter(x => x.url.includes('Bilddienst')).pop()!.init.body); eq(c.output_config.format.type, 'json_schema'); eq(c.messages[0].content[0].source.media_type, 'image/jpeg')
} })
Deno.test({ name: 'Konto löschen nur mit Bestätigung', ...opt, fn: async () => { const f = await load('account'); eq((await f.post({ action: 'delete' })).status, 400); eq((await f.post({ action: 'delete', confirm: 'LÖSCHEN' })).body, { ok: true }) } })
