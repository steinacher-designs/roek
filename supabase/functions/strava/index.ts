import { admin, dropToken, Fail, fnUrl, json, loadToken, need, newState, saveToken, serve, takeState, toApp, TOKEN_KEY, user } from '../_shared/util.ts'

// Strava stellt ab 4. Januar 2027 auf eine neue Adresse um. Die Funktion wechselt von selbst und fällt zurück,
// falls die neue nicht erreichbar ist. STRAVA_API_URL überschreibt beides.
const OLD = 'https://www.strava.com/api/v3'
const hosts = () => { const own = Deno.env.get('STRAVA_API_URL'); return own ? [own.replace(/\/+$/, '')] : Date.now() >= Date.UTC(2027, 0, 5) ? ['https://api-v3.strava.com', OLD] : [OLD] }
async function api(path: string, init: RequestInit = {}): Promise<Response> { let err: unknown; for (const h of hosts()) try { return await fetch(`${h}${path}`, init) } catch (e) { err = e } console.error(err); throw new Fail('Strava ist gerade nicht erreichbar.', 502) }
/** Geheimnis der Webhook-Adresse, vom Serverschlüssel abgeleitet. So braucht es kein weiteres Secret. */
const hookKey = async () => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`strava-webhook:${TOKEN_KEY}`)))].slice(0, 20).map(x => x.toString(16).padStart(2, '0')).join('')
const appAuth = () => ({ client_id: need('STRAVA_CLIENT_ID'), client_secret: need('STRAVA_CLIENT_SECRET') })
type Sub = { id: number; callback_url: string }
async function subs(): Promise<Sub[]> { const r = await api(`/push_subscriptions?${new URLSearchParams(appAuth())}`); return r.ok ? await r.json() : [] }
/** Webhook einmal je Anwendung anmelden. Strava erlaubt genau einen. */
async function ensureHook(): Promise<boolean> {
  const url = `${fnUrl('strava')}?hook=${await hookKey()}`; const l = await subs(); if (l.some(x => x.callback_url === url)) return true
  for (const x of l) if (x.callback_url.startsWith(fnUrl('strava'))) await api(`/push_subscriptions/${x.id}?${new URLSearchParams(appAuth())}`, { method: 'DELETE' })
  const r = await api('/push_subscriptions', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ ...appAuth(), callback_url: url, verify_token: await hookKey() }) }); if (!r.ok) console.error('Webhook', r.status, await r.text()); return r.ok
}
type Tok = { access_token: string; refresh_token: string; expires_at: number; scope?: string; athlete?: string }

async function token(params: Record<string, string>) {
  const r = await fetch('https://www.strava.com/oauth/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: need('STRAVA_CLIENT_ID'), client_secret: need('STRAVA_CLIENT_SECRET'), ...params }) })
  if (!r.ok) throw new Fail(r.status === 400 || r.status === 401 ? 'Strava hat die Verbindung abgelehnt. Bitte neu verbinden.' : `Strava antwortet mit Fehler ${r.status}.`, 502)
  return await r.json()
}
async function access(uid: string): Promise<string> {
  const t = await loadToken<Tok>(uid, 'strava'); if (!t) throw new Fail('Strava ist nicht verbunden.', 409)
  if (t.secret.expires_at * 1000 > Date.now() + 6e5) return t.secret.access_token
  const n = await token({ grant_type: 'refresh_token', refresh_token: t.secret.refresh_token })
  // Strava kann den Refresh-Token bei jeder Erneuerung wechseln, immer den neuesten behalten
  await saveToken(uid, 'strava', { ...t.secret, access_token: n.access_token, refresh_token: n.refresh_token, expires_at: n.expires_at }, { external_id: t.external_id, expires_at: new Date(n.expires_at * 1000).toISOString() })
  return n.access_token
}
async function get(uid: string, path: string) {
  const r = await api(path, { headers: { authorization: `Bearer ${await access(uid)}` } })
  if (r.status === 401) throw new Fail('Die Strava-Freigabe ist abgelaufen. Bitte neu verbinden.', 409)
  if (r.status === 402 || r.status === 403) throw new Fail('Strava verweigert den Zugriff. Prüfe die Freigabe und ob dein Strava-Abo für den API-Zugang aktiv ist.', 403)
  if (r.status === 429) throw new Fail('Das Abruflimit von Strava ist erreicht. Versuche es in 15 Minuten erneut.', 429)
  if (r.status === 404) return null
  if (!r.ok) throw new Fail(`Strava antwortet mit Fehler ${r.status}.`, 502)
  return await r.json()
}
// deno-lint-ignore no-explicit-any
const map = (a: any) => ({ externalId: String(a.id_str ?? a.id), name: a.name, sportRaw: a.sport_type ?? a.type, startedAt: Date.parse(a.start_date), distance: a.distance ? Math.round(a.distance) : null, duration: a.elapsed_time, moving: a.moving_time, avgSpeed: a.average_speed ?? null, maxSpeed: a.max_speed ?? null, avgHr: a.average_heartrate ?? null, maxHr: a.max_heartrate ?? null, elevation: a.total_elevation_gain ?? null, watts: a.average_watts ?? null, maxWatts: a.max_watts ?? null, cadence: a.average_cadence ? Math.round(a.average_cadence * (/run/i.test(a.sport_type ?? '') ? 2 : 1)) : null })

serve(async req => {
  const q = new URL(req.url).searchParams
  if (q.has('hook')) {
    if (q.get('hook') !== (await hookKey())) throw new Fail('Nicht erlaubt.', 403)
    // Prüfung beim Anmelden des Webhooks
    if (req.method === 'GET') return q.get('hub.mode') === 'subscribe' && q.get('hub.verify_token') === (await hookKey()) ? json({ 'hub.challenge': q.get('hub.challenge') }) : json({ error: 'Nicht erlaubt.' }, 403)
    const e = await req.json(); const { data: owners } = await admin.from('external_tokens').select('user_id').eq('provider', 'strava').eq('external_id', String(e.owner_id))
    const revoked = e.object_type === 'athlete' && String(e.updates?.authorized) === 'false'; const kind = revoked ? 'revoked' : e.object_type === 'activity' && ['create', 'update', 'delete'].includes(e.aspect_type) ? e.aspect_type : null
    if (kind) for (const o of owners ?? []) { await admin.from('provider_events').insert({ user_id: o.user_id, provider: 'strava', kind, object_id: revoked ? '' : String(e.object_id) }); if (revoked) await dropToken(o.user_id, 'strava') }
    return json({ ok: true })
  }
  if (req.method === 'GET') {
    const st = await takeState(q.get('state')); if (!st) return toApp('strava=abgelaufen')
    if (q.get('error') || !q.get('code')) return toApp('strava=abgelehnt')
    if (!/activity:read/.test(q.get('scope') ?? '')) return toApp('strava=rechte')
    try { const t = await token({ grant_type: 'authorization_code', code: q.get('code')! }); const name = [t.athlete?.firstname, t.athlete?.lastname].filter(Boolean).join(' '); await saveToken(st.user_id, 'strava', { access_token: t.access_token, refresh_token: t.refresh_token, expires_at: t.expires_at, scope: q.get('scope'), athlete: name }, { external_id: String(t.athlete?.id ?? ''), expires_at: new Date(t.expires_at * 1000).toISOString() }) } catch (e) { console.error(e); return toApp('strava=fehler') }
    return toApp('strava=ok')
  }
  const u = await user(req); const b = await req.json()
  switch (b.action) {
    case 'start': { need('STRAVA_CLIENT_SECRET'); return json({ url: `https://www.strava.com/oauth/authorize?${new URLSearchParams({ client_id: need('STRAVA_CLIENT_ID'), redirect_uri: fnUrl('strava'), response_type: 'code', approval_prompt: b.write ? 'force' : 'auto', scope: `read,activity:read_all${b.write ? ',activity:write' : ''}`, state: await newState(u.id) })}` }) }
    case 'status': { const t = await loadToken<Tok>(u.id, 'strava'); return json({ configured: !!Deno.env.get('STRAVA_CLIENT_ID'), connected: !!t, name: t?.secret.athlete ?? null, write: /activity:write/.test(t?.secret.scope ?? '') }) }
    // Neue Aktivitäten melden sich über den Webhook. Hier nur abholen, was seit dem letzten Mal passiert ist.
    case 'hook': { if (!(await loadToken(u.id, 'strava'))) throw new Fail('Strava ist nicht verbunden.', 409); return json({ ok: await ensureHook() }) }
    case 'events': {
      const { data, error } = await admin.from('provider_events').select('id,kind,object_id').eq('user_id', u.id).eq('provider', 'strava').order('id').limit(500); if (error) throw error
      const l = data ?? []; if (l.length) await admin.from('provider_events').delete().eq('user_id', u.id).eq('provider', 'strava').lte('id', l[l.length - 1].id)
      return json({ events: l.map(x => ({ kind: x.kind, id: x.object_id })), connected: !!(await loadToken(u.id, 'strava')) })
    }
    case 'export': {
      const t = await loadToken<Tok>(u.id, 'strava'); if (!t) throw new Fail('Strava ist nicht verbunden.', 409); if (!/activity:write/.test(t.secret.scope ?? '')) throw new Fail('Dafür fehlt die Erlaubnis zum Hochladen. Verbinde Strava einmal neu und lass das Häkchen gesetzt.', 403)
      const sport = ['WeightTraining', 'Run', 'Ride', 'Hike', 'Walk', 'Swim', 'Workout'].includes(b.sport) ? b.sport : 'Workout'; const sec = Math.round(Number(b.duration)); if (!(sec > 0 && sec < 864e2) || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(String(b.startLocal))) throw new Fail('Dieses Training lässt sich nicht senden.')
      const p = new URLSearchParams({ name: String(b.name ?? 'Training').slice(0, 120), sport_type: sport, start_date_local: `${b.startLocal}Z`, elapsed_time: String(sec), description: String(b.description ?? '').slice(0, 4000) }); if (Number(b.distance) > 0) p.set('distance', String(Math.round(Number(b.distance)))); if (sport === 'WeightTraining') p.set('trainer', '1')
      const r = await api('/activities', { method: 'POST', headers: { authorization: `Bearer ${await access(u.id)}`, 'content-type': 'application/x-www-form-urlencoded' }, body: p })
      if (r.status === 409) throw new Fail('Dieses Training gibt es bei Strava schon.', 409); if (r.status === 401 || r.status === 403) throw new Fail('Strava hat das Hochladen nicht erlaubt. Bitte neu verbinden.', 403); if (r.status === 429) throw new Fail('Das Abruflimit von Strava ist erreicht. Versuche es in 15 Minuten erneut.', 429); if (!r.ok) throw new Fail(`Strava antwortet mit Fehler ${r.status}.`, 502)
      const a = await r.json(); return json({ id: String(a.id_str ?? a.id) })
    }
    case 'sync': { const page = Math.max(0, Math.min(99, Number(b.page) || 0)); const per = 100; const l = await get(u.id, `/athlete/activities?${new URLSearchParams({ per_page: String(per), page: String(page + 1), ...(b.after ? { after: String(Math.floor(Number(b.after))) } : {}) })}`) ?? []; return json({ activities: l.map(map), more: l.length === per }) }
    case 'streams': {
      if (!/^\d+$/.test(String(b.id))) throw new Fail('Ungültige Aktivität.')
      const s = await get(u.id, `/activities/${b.id}/streams?keys=time,latlng,altitude,heartrate,distance,watts,cadence&key_by_type=true`); const t: number[] = s?.time?.data ?? []; const k = Math.max(1, Math.ceil(t.length / 4000))
      return json({ points: t.map((x, i) => ({ t: x, lat: s.latlng?.data[i]?.[0], lon: s.latlng?.data[i]?.[1], ele: s.altitude?.data[i], hr: s.heartrate?.data[i], d: s.distance?.data[i], w: s.watts?.data[i], c: s.cadence?.data[i] })).filter((_, i) => i % k === 0 || i === t.length - 1) })
    }
    case 'disconnect': {
      const t = await loadToken<Tok>(u.id, 'strava')
      if (t) { const r = await fetch('https://www.strava.com/oauth/revoke', { method: 'POST', headers: { authorization: `Basic ${btoa(`${need('STRAVA_CLIENT_ID')}:${need('STRAVA_CLIENT_SECRET')}`)}`, 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: t.secret.refresh_token }) }); await dropToken(u.id, 'strava'); await admin.from('provider_events').delete().eq('user_id', u.id).eq('provider', 'strava'); return json({ ok: true, revoked: r.ok }) }
      return json({ ok: true, revoked: true })
    }
  }
  throw new Fail('Unbekannte Aktion.')
})
