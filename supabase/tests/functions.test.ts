// Prüft die Backend-Funktionen gegen nachgebildete Antworten von Supabase, Garmin und Strava.
// Start: deno test --allow-env --allow-net --allow-read --allow-import supabase/tests
// deno-lint-ignore-file no-explicit-any
const UID = '00000000-0000-0000-0000-00000000000a'
Object.entries({ SUPABASE_URL: 'https://db.test', SUPABASE_SECRET_KEYS: '{"default":"sb_secret_x"}', TOKEN_KEY: 'k'.repeat(40), APP_URL: 'https://name.github.io/roek/', STRAVA_CLIENT_ID: '1', STRAVA_CLIENT_SECRET: 'geheim', GARMIN_CLIENT_ID: 'g', GARMIN_CLIENT_SECRET: 'gs', GARMIN_PUSH_SECRET: 'push' }).forEach(([k, v]) => Deno.env.set(k, v))
const tables: Record<string, any[]> = { external_tokens: [], oauth_states: [], incoming_activities: [], incoming_health: [], provider_events: [], signup_log: [] }; let closed = false; const made: any[] = []; const calls: { url: string; init: any }[] = []; const hooks: any[] = []; let sent: any = null; let stravaExpired = false
const J = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } })
globalThis.fetch = (async (input: any, init: any = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url ?? input); const method = init.method ?? 'GET'; const H = new Headers(init.headers); calls.push({ url: url.href, init })
  if (url.host === 'db.test') {
    if (url.pathname === '/auth/v1/user') return H.get('authorization') === 'Bearer gut' ? J({ id: UID, aud: 'authenticated' }) : J({ message: 'bad jwt' }, 401)
    if (url.pathname === '/auth/v1/settings') return H.get('apikey') === 'pub' ? J({ disable_signup: closed }) : J({}, 401)
    if (url.pathname === '/auth/v1/admin/users' && method === 'POST') { const b = JSON.parse(init.body); if (made.some(x => x.email === b.email)) return J({ code: 422, error_code: 'email_exists', msg: 'A user with this email address has already been registered' }, 422); made.push(b); return J({ id: UID, email: b.email }) }
    if (url.pathname.endsWith('/rpc/flag_on')) return J(true)
    if (url.pathname.startsWith('/storage/')) return J([])
    if (url.pathname.startsWith('/auth/v1/admin/users')) return J({})
    if (url.pathname.endsWith('/signup_log')) { if (method === 'POST') { tables.signup_log.push(JSON.parse(init.body)); return new Response(null, { status: 201 }) } return J(method === 'DELETE' ? [] : tables.signup_log) }
    const t = tables[url.pathname.split('/').pop()!]; const f = [...url.searchParams].filter(([, v]) => v.startsWith('eq.')); const hit = (r: any) => f.every(([k, v]) => String(r[k]) === v.slice(3)); const one = H.get('accept')?.includes('pgrst.object')
    if (method === 'POST') { const b = JSON.parse(init.body); const l = Array.isArray(b) ? b : [b]; for (const r of l) { if (url.pathname.endsWith('provider_events')) r.id = t.length + 1; r.created_at ??= new Date().toISOString(); const i = url.pathname.endsWith('provider_events') ? -1 : t.findIndex(x => x.user_id === r.user_id && (r.provider ? x.provider === r.provider : r.id ? x.id === r.id : r.key ? x.key === r.key && x.date === r.date : x.state === r.state)); if (i >= 0) t[i] = { ...t[i], ...r }; else t.push(r) } return new Response(null, { status: 201 }) }
    const lte = [...url.searchParams].find(([, v]) => v.startsWith('lte.')); const m = (f.length ? t.filter(hit) : method === 'DELETE' ? [] : t).filter(r => !lte || Number(r[lte[0]]) <= Number(lte[1].slice(4))); if (method === 'DELETE') m.forEach(x => t.splice(t.indexOf(x), 1)); return J(one ? m[0] ?? null : m)
  }
  if (url.href.includes('personal-api-key/token')) return H.get('authorization') === 'ApiKey meinschluessel' ? new Response('jwt.garmin.token') : new Response('', { status: 401 })
  if (url.pathname.endsWith('/search/activities')) return J([{ activityId: 7, activityName: 'Wien Lauf', startTimeGMT: '2026-12-01 07:00:00', activityType: { typeKey: 'running' }, distance: 10012.3, duration: 3000.5, averageHR: 150, hrTimeInZone_1: 60 }])
  if (url.pathname.includes('/download-service/')) return new Response(new Uint8Array([80, 75, 3, 4]))
  if (url.href === 'https://www.strava.com/oauth/token') { const p = new URLSearchParams(init.body); return p.get('grant_type') === 'refresh_token' ? J({ access_token: 'neu', refresh_token: 'r2', expires_at: Date.now() / 1000 + 21600 }) : J({ access_token: 'alt', refresh_token: 'r1', expires_at: Date.now() / 1000 + (stravaExpired ? 1 : 21600), athlete: { id: 5, firstname: 'Max' } }) }
  if (url.pathname.endsWith('/athlete/activities')) return J([{ id: 9, id_str: '9', name: 'Runde', sport_type: 'Ride', start_date: '2026-12-01T07:00:00Z', distance: 40000, elapsed_time: 5000, moving_time: 4800, average_speed: 8.3 }])
  if (url.pathname.endsWith('/push_subscriptions')) { if (method === 'GET') return J(hooks); const p = new URLSearchParams(init.body); hooks.push({ id: 3, callback_url: p.get('callback_url') }); return J({ id: 3 }, 201) }
  if (url.pathname.endsWith('/api/v3/activities') && method === 'POST') { sent = Object.fromEntries(new URLSearchParams(init.body)); return J({ id: 555, id_str: '555' }, 201) }
  if (url.pathname.includes('dailySleepSummariesByDate')) return J([{ calendarDate: '2026-12-01', sleepTimeSeconds: 27000, sleepScores: { overall: { value: 81 } } }, { calendarDate: '2026-12-02', sleepTimeSeconds: null }])
  if (url.pathname.includes('/hrv/daily/')) return J({ hrvSummaries: [{ calendarDate: '2026-12-01', lastNightAvg: 61 }] })
  if (url.pathname.includes('/stats/stress/')) return J([{ calendarDate: '2026-12-01', values: { overallStressLevel: 34 } }])
  if (url.pathname.includes('dailysummaries')) return new Response('', { status: 500 })
  if (url.href === 'https://www.strava.com/oauth/revoke') return J({})
  if (url.href.includes('di-oauth2-service')) return J({ access_token: 'p', refresh_token: 'pr', expires_in: 86400 })
  if (url.href.endsWith('/user/id')) return J({ userId: 'gu1' })
  return new Response('unerwartet: ' + url.href, { status: 500 })
}) as typeof fetch
let handler: (r: Request) => Promise<Response>; (Deno as any).serve = (h: any) => { handler = h }
const loaded: Record<string, typeof handler> = {}
const load = async (n: string) => { await import(`../functions/${n}/index.ts`); const h = (loaded[n] ??= handler); return { post: async (body: unknown, auth = 'Bearer gut') => { const r = await h(new Request(`https://db.test/functions/v1/${n}`, { method: 'POST', headers: { authorization: auth }, body: JSON.stringify(body) })); return { status: r.status, body: await r.json() } }, raw: (u: string, i?: RequestInit) => h(new Request(`https://db.test/functions/v1/${n}${u}`, i)) } }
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
Deno.test({ name: 'Garmin: Zusatzwerte nur auf ausdrückliche Anforderung', ...opt, fn: async () => {
  const f = await load('garmin'); await f.post({ action: 'connect', key: 'meinschluessel' }); const a = (await f.post({ action: 'health', from: '2026-12-01', to: '2026-12-07' })).body; eq(a.values.map((x: any) => x.key), ['sleep', 'hrv']); const b = (await f.post({ action: 'health', from: '2026-12-01', to: '2026-12-07', more: true })).body; eq(b.values.map((x: any) => [x.key, x.value]), [['sleep', 7.5], ['score', 81], ['hrv', 61], ['stress', 34]]); eq(b.failed, ['Tageswerte']); await f.post({ action: 'disconnect' })
} })
Deno.test({ name: 'Garmin-Partner: Tageswerte landen beim richtigen Konto und werden nach dem Abholen gelöscht', ...opt, fn: async () => {
  const f = await load('garmin-partner'); tables.external_tokens.push({ user_id: UID, provider: 'garmin_partner', external_id: 'gu9', secret: 'x' }); const c = { calendarDate: '2026-12-02' }
  eq((await f.raw('?push=push', { method: 'POST', body: JSON.stringify({ sleeps: [{ userId: 'gu9', ...c, durationInSeconds: 25200, overallSleepScore: { value: 77 } }, { userId: 'fremd', ...c, durationInSeconds: 9999 }], dailies: [{ userId: 'gu9', ...c, restingHeartRateInBeatsPerMinute: 49, averageStressLevel: -1 }], hrv: [{ userId: 'gu9', ...c, lastNightAvg: 58 }], stressDetails: [{ userId: 'gu9', ...c, timeOffsetBodyBatteryValues: { 0: 40, 180: 92 } }] }) })).status, 200)
  eq(tables.incoming_health.map((x: any) => [x.key, x.value]).sort(), [['bb', 92], ['hrv', 58], ['rhr', 49], ['score', 77], ['sleep', 7]]); eq((await f.post({ action: 'health' })).body.values.length, 3); eq(tables.incoming_health.length, 0)
} })
Deno.test({ name: 'Konto löschen nur mit Bestätigung', ...opt, fn: async () => { const f = await load('account'); eq((await f.post({ action: 'delete' })).status, 400); eq((await f.post({ action: 'delete', confirm: 'LÖSCHEN' })).body, { ok: true }) } })

Deno.test({ name: 'Strava: Webhook, Ereignisse, Senden, Widerruf', ...opt, fn: async () => {
  const f = await load('strava'); tables.external_tokens.length = 0; tables.provider_events.length = 0
  const go = async (scope: string, write = false) => { const u = new URL((await f.post({ action: 'start', write })).body.url); eq(u.searchParams.get('scope')!.includes('activity:write'), write); return await f.raw(`?state=${u.searchParams.get('state')}&code=c&scope=${scope}`) }
  await go('read,activity:read_all'); eq((await f.post({ action: 'export', name: 'Push', startLocal: '2026-12-01T18:00:00', duration: 3600, sport: 'WeightTraining' })).status, 403)
  eq((await f.post({ action: 'hook' })).body, { ok: true }); eq(hooks.length, 1); await f.post({ action: 'hook' }); eq(hooks.length, 1); const q = new URL(hooks[0].callback_url).search; const key = new URLSearchParams(q).get('hook')!; eq(hooks[0].callback_url.length < 256, true)
  eq(await (await f.raw(`${q}&hub.mode=subscribe&hub.challenge=abc&hub.verify_token=${key}`)).json(), { 'hub.challenge': 'abc' }); eq((await f.raw('?hook=falsch&hub.mode=subscribe')).status, 403)
  const ev = (b: unknown, s = q) => f.raw(s, { method: 'POST', body: JSON.stringify(b) }); eq((await ev({ object_type: 'activity', aspect_type: 'create', object_id: 9, owner_id: 5 }, '?hook=x')).status, 403); await ev({ object_type: 'activity', aspect_type: 'create', object_id: 9, owner_id: 5 }); await ev({ object_type: 'activity', aspect_type: 'delete', object_id: 8, owner_id: 5 }); await ev({ object_type: 'activity', aspect_type: 'create', object_id: 1, owner_id: 99 })
  eq((await f.post({ action: 'events' })).body, { events: [{ kind: 'create', id: '9' }, { kind: 'delete', id: '8' }], connected: true }); eq((await f.post({ action: 'events' })).body.events, [])
  await go('read,activity:read_all,activity:write', true); eq((await f.post({ action: 'status' })).body.write, true); eq((await f.post({ action: 'export', name: 'Push', startLocal: '2026-12-01T18:00:00', duration: 3600, sport: 'WeightTraining', description: 'x' })).body, { id: '555' }); eq([sent.sport_type, sent.elapsed_time, sent.start_date_local], ['WeightTraining', '3600', '2026-12-01T18:00:00Z']); eq((await f.post({ action: 'export', startLocal: 'x', duration: 5 })).status, 400)
  await ev({ object_type: 'athlete', aspect_type: 'update', object_id: 5, owner_id: 5, updates: { authorized: 'false' } }); eq(tables.external_tokens.length, 0); eq((await f.post({ action: 'events' })).body, { events: [{ kind: 'revoked', id: '' }], connected: false })
} })
Deno.test({ name: 'Garmin: Gesundheitswerte, nur was vorhanden ist', ...opt, fn: async () => {
  const f = await load('garmin'); await f.post({ action: 'connect', key: 'meinschluessel' }); const r = await f.post({ action: 'health', from: '2026-12-01', to: '2026-12-07' }); eq(r.body, { values: [{ key: 'sleep', date: '2026-12-01', value: 7.5 }, { key: 'hrv', date: '2026-12-01', value: 61 }], failed: ['Tageswerte'] }); eq((await f.post({ action: 'health', from: 'x', to: 'y' })).status, 400)
} })

Deno.test({ name: 'Registrierung: prüft Eingaben, legt bestätigtes Konto an, bremst und achtet die Projekteinstellung', ...opt, fn: async () => {
  const f = await load('signup'); const go = async (email: string, password: string, ip = '1.1.1.1', apikey = 'pub') => { const r = await f.raw('', { method: 'POST', headers: { apikey, 'x-forwarded-for': ip }, body: JSON.stringify({ email, password }) }); return r.status }
  eq(await go('quatsch', '12345678'), 400); eq(await go('a@b.at', 'kurz'), 400); eq(await go('a@b.at', '12345678', '1.1.1.1', 'falsch'), 401); eq(made.length, 0)
  eq(await go('A@b.at ', '12345678'), 200); eq([made[0].email, made[0].email_confirm], ['a@b.at', true]); eq(await go('a@b.at', '12345678'), 409); if (JSON.stringify(tables.signup_log).includes('1.1.1.1')) throw new Error('Adresse liegt im Klartext')
  for (const n of [1, 2, 3]) eq(await go(`x${n}@b.at`, '12345678'), 200); eq(await go('y@b.at', '12345678'), 429); eq(await go('z@b.at', '12345678', '2.2.2.2'), 200); closed = true; eq(await go('w@b.at', '12345678', '3.3.3.3'), 403); closed = false
} })

Deno.test({ name: 'Push: verschlüsselt nach Norm, das Gegenstück kann es lesen, Signatur stimmt', ...opt, fn: async () => {
  const w = await import('../functions/_shared/webpush.ts'); const te = new TextEncoder(); const ua = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair; const pub = new Uint8Array(await crypto.subtle.exportKey('raw', ua.publicKey)); const auth = crypto.getRandomValues(new Uint8Array(16))
  const m = await w.encrypt('Hallo Ø', w.b64u(pub), w.b64u(auth)); const salt = m.slice(0, 16); const as = m.slice(21, 86); const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', as, { name: 'ECDH', namedCurve: 'P-256' }, false, []) }, ua.privateKey, 256))
  const h = async (s: Uint8Array, i: Uint8Array, info: Uint8Array, n: number) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: s as any, info: info as any }, await crypto.subtle.importKey('raw', i as any, 'HKDF', false, ['deriveBits']), n * 8))
  const ikm = await h(auth, shared, new Uint8Array([...te.encode('WebPush: info\0'), ...pub, ...as]), 32); const d = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: await h(salt, ikm, te.encode('Content-Encoding: nonce\0'), 12) }, await crypto.subtle.importKey('raw', await h(salt, ikm, te.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['decrypt']), m.slice(86))); eq(new TextDecoder().decode(d.slice(0, -1)), 'Hallo Ø')
  const k = await w.newKeys(); const old = globalThis.fetch; let a = ''; globalThis.fetch = (async (_: any, i: any) => { a = i.headers.authorization; return new Response('', { status: 201 }) }) as any; eq(await w.send({ endpoint: 'https://web.push.apple.com/x', p256dh: w.b64u(pub), auth: w.b64u(auth) }, 'x', k, 'https://a.b/'), 201); globalThis.fetch = old
  const [hd, pl, sg] = a.match(/t=([^,]+)/)![1].split('.'); eq(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, await crypto.subtle.importKey('raw', w.unb64u(k.pub), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']), w.unb64u(sg), te.encode(`${hd}.${pl}`)), true); eq(JSON.parse(new TextDecoder().decode(w.unb64u(pl))).aud, 'https://web.push.apple.com')
} })
