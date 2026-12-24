import { admin, b64, dropToken, Fail, fnUrl, json, loadToken, need, newState, saveToken, serve, takeState, toApp, user } from '../_shared/util.ts'

// Vorbereitung für das Garmin Connect Developer Program (Activity API, OAuth 2.0 mit PKCE, Push).
// Wird erst aktiv, wenn Garmin den Zugang freigegeben hat und GARMIN_CLIENT_ID, GARMIN_CLIENT_SECRET
// und GARMIN_PUSH_SECRET hinterlegt sind. Für die eigene Nutzung reicht die Funktion „garmin“.
const TOKEN = 'https://connectapi.garmin.com/di-oauth2-service/oauth/token'
type Tok = { access_token: string; refresh_token: string; until: number }
const url64 = (b: Uint8Array) => b64(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
async function token(p: Record<string, string>): Promise<Tok> {
  const r = await fetch(TOKEN, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: need('GARMIN_CLIENT_ID'), client_secret: need('GARMIN_CLIENT_SECRET'), ...p }) })
  if (!r.ok) throw new Fail(`Garmin antwortet mit Fehler ${r.status}.`, 502); const t = await r.json(); return { access_token: t.access_token, refresh_token: t.refresh_token, until: Date.now() + (t.expires_in - 600) * 1000 }
}
async function access(uid: string) { const t = await loadToken<Tok>(uid, 'garmin_partner'); if (!t) throw new Fail('Garmin ist nicht verbunden.', 409); if (t.secret.until > Date.now()) return t.secret.access_token; const n = await token({ grant_type: 'refresh_token', refresh_token: t.secret.refresh_token }); await saveToken(uid, 'garmin_partner', n, { external_id: t.external_id }); return n.access_token }
const same = (a: string, b: string) => { const x = new TextEncoder().encode(a); const y = new TextEncoder().encode(b); let d = x.length ^ y.length; for (let i = 0; i < x.length; i++) d |= x[i] ^ (y[i % Math.max(1, y.length)] ?? 0); return d === 0 }

serve(async req => {
  const q = new URL(req.url).searchParams
  if (req.method === 'GET') {
    const st = await takeState(q.get('state')); if (!st?.verifier) return toApp('garmin=abgelaufen'); if (!q.get('code')) return toApp('garmin=abgelehnt')
    try { const t = await token({ grant_type: 'authorization_code', code: q.get('code')!, code_verifier: st.verifier, redirect_uri: fnUrl('garmin-partner') }); const id = (await (await fetch('https://apis.garmin.com/wellness-api/rest/user/id', { headers: { authorization: `Bearer ${t.access_token}` } })).json()).userId; if (!id) throw new Error('userId fehlt'); await saveToken(st.user_id, 'garmin_partner', t, { external_id: id }) } catch (e) { console.error(e); return toApp('garmin=fehler') }
    return toApp('garmin=ok')
  }
  // Push-Benachrichtigung von Garmin. Das Geheimnis steht in der im Portal hinterlegten Adresse.
  if (q.has('push')) {
    if (!same(q.get('push')!, need('GARMIN_PUSH_SECRET'))) throw new Fail('Nicht erlaubt.', 403)
    const b = await req.json()
    // deno-lint-ignore no-explicit-any
    for (const a of (b.activities ?? []) as any[]) {
      const { data: o } = await admin.from('external_tokens').select('user_id').eq('provider', 'garmin_partner').eq('external_id', a.userId).maybeSingle(); if (!o) continue
      const id = String(a.activityId ?? a.summaryId); await admin.from('incoming_activities').upsert({ user_id: o.user_id, id, data: { externalId: id, name: a.activityName ?? 'Garmin-Aktivität', sportRaw: a.activityType, startedAt: a.startTimeInSeconds * 1000, duration: a.durationInSeconds, distance: a.distanceInMeters ? Math.round(a.distanceInMeters) : null, avgSpeed: a.averageSpeedInMetersPerSecond ?? null, maxSpeed: a.maxSpeedInMetersPerSecond ?? null, avgHr: a.averageHeartRateInBeatsPerMinute ?? null, maxHr: a.maxHeartRateInBeatsPerMinute ?? null, elevation: a.totalElevationGainInMeters ?? null, kcal: a.activeKilocalories ?? null, cadence: a.averageRunCadenceInStepsPerMinute ?? a.averageBikeCadenceInRoundsPerMinute ?? null } })
    }
    for (const r of (b.deregistrations ?? []) as { userId: string }[]) await admin.from('external_tokens').delete().eq('provider', 'garmin_partner').eq('external_id', r.userId)
    return new Response(null, { status: 200 })
  }
  const u = await user(req); const b = await req.json()
  switch (b.action) {
    case 'start': { need('GARMIN_CLIENT_SECRET'); const v = url64(crypto.getRandomValues(new Uint8Array(48))); const c = url64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)))); return json({ url: `https://connect.garmin.com/oauth2Confirm?${new URLSearchParams({ response_type: 'code', client_id: need('GARMIN_CLIENT_ID'), code_challenge: c, code_challenge_method: 'S256', redirect_uri: fnUrl('garmin-partner'), state: await newState(u.id, v) })}` }) }
    case 'status': return json({ configured: !!Deno.env.get('GARMIN_CLIENT_ID'), connected: !!(await loadToken(u.id, 'garmin_partner')) })
    case 'sync': { const { data, error } = await admin.from('incoming_activities').select('data').eq('user_id', u.id).order('created_at').range((Number(b.page) || 0) * 100, (Number(b.page) || 0) * 100 + 99); if (error) throw error; return json({ activities: data.map(x => x.data), more: data.length === 100 }) }
    case 'disconnect': { try { await fetch('https://apis.garmin.com/wellness-api/rest/user/registration', { method: 'DELETE', headers: { authorization: `Bearer ${await access(u.id)}` } }) } catch { /* lokal trotzdem trennen */ } await dropToken(u.id, 'garmin_partner'); await admin.from('incoming_activities').delete().eq('user_id', u.id); return json({ ok: true }) }
  }
  throw new Fail('Unbekannte Aktion.')
})
