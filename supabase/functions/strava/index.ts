import { dropToken, Fail, fnUrl, json, loadToken, need, newState, saveToken, serve, takeState, toApp, user } from '../_shared/util.ts'

// Ab 4. Januar 2027 stellt Strava auf https://api-v3.strava.com um. Dann das Secret STRAVA_API_URL setzen, der Code bleibt gleich.
const API = Deno.env.get('STRAVA_API_URL') ?? 'https://www.strava.com/api/v3'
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
  const r = await fetch(`${API}${path}`, { headers: { authorization: `Bearer ${await access(uid)}` } })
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
  if (req.method === 'GET') {
    const q = new URL(req.url).searchParams; const st = await takeState(q.get('state')); if (!st) return toApp('strava=abgelaufen')
    if (q.get('error') || !q.get('code')) return toApp('strava=abgelehnt')
    if (!/activity:read/.test(q.get('scope') ?? '')) return toApp('strava=rechte')
    try { const t = await token({ grant_type: 'authorization_code', code: q.get('code')! }); const name = [t.athlete?.firstname, t.athlete?.lastname].filter(Boolean).join(' '); await saveToken(st.user_id, 'strava', { access_token: t.access_token, refresh_token: t.refresh_token, expires_at: t.expires_at, scope: q.get('scope'), athlete: name }, { external_id: String(t.athlete?.id ?? ''), expires_at: new Date(t.expires_at * 1000).toISOString() }) } catch (e) { console.error(e); return toApp('strava=fehler') }
    return toApp('strava=ok')
  }
  const u = await user(req); const b = await req.json()
  switch (b.action) {
    case 'start': { need('STRAVA_CLIENT_SECRET'); need('TOKEN_KEY'); need('APP_URL'); return json({ url: `https://www.strava.com/oauth/authorize?${new URLSearchParams({ client_id: need('STRAVA_CLIENT_ID'), redirect_uri: fnUrl('strava'), response_type: 'code', approval_prompt: 'auto', scope: 'read,activity:read_all', state: await newState(u.id) })}` }) }
    case 'status': { const t = await loadToken<Tok>(u.id, 'strava'); return json({ configured: !!Deno.env.get('STRAVA_CLIENT_ID'), connected: !!t, name: t?.secret.athlete ?? null }) }
    case 'sync': { const page = Math.max(0, Math.min(99, Number(b.page) || 0)); const per = 100; const l = await get(u.id, `/athlete/activities?${new URLSearchParams({ per_page: String(per), page: String(page + 1), ...(b.after ? { after: String(Math.floor(Number(b.after))) } : {}) })}`) ?? []; return json({ activities: l.map(map), more: l.length === per }) }
    case 'streams': {
      if (!/^\d+$/.test(String(b.id))) throw new Fail('Ungültige Aktivität.')
      const s = await get(u.id, `/activities/${b.id}/streams?keys=time,latlng,altitude,heartrate,distance,watts,cadence&key_by_type=true`); const t: number[] = s?.time?.data ?? []; const k = Math.max(1, Math.ceil(t.length / 4000))
      return json({ points: t.map((x, i) => ({ t: x, lat: s.latlng?.data[i]?.[0], lon: s.latlng?.data[i]?.[1], ele: s.altitude?.data[i], hr: s.heartrate?.data[i], d: s.distance?.data[i], w: s.watts?.data[i], c: s.cadence?.data[i] })).filter((_, i) => i % k === 0 || i === t.length - 1) })
    }
    case 'disconnect': {
      const t = await loadToken<Tok>(u.id, 'strava')
      if (t) { const r = await fetch('https://www.strava.com/oauth/revoke', { method: 'POST', headers: { authorization: `Basic ${btoa(`${need('STRAVA_CLIENT_ID')}:${need('STRAVA_CLIENT_SECRET')}`)}`, 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: t.secret.refresh_token }) }); await dropToken(u.id, 'strava'); return json({ ok: true, revoked: r.ok }) }
      return json({ ok: true, revoked: true })
    }
  }
  throw new Fail('Unbekannte Aktion.')
})
