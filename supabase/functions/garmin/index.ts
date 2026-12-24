import { b64, dropToken, Fail, json, loadToken, saveToken, serve, user } from '../_shared/util.ts'

// Garmin Connect Personal API: offizieller, persönlicher Zugang zu den eigenen Daten.
// https://developer.garmin.com/gc-developer-program/personal/personal-api
const API = 'https://personal.connectapi.garmin.com'
type Tok = { key: string; token: string; until: number }

async function exchange(key: string): Promise<Tok> {
  const r = await fetch(`${API}/personalapitoken-service/personal-api/personal-api-key/token`, { method: 'POST', headers: { authorization: `ApiKey ${key}` } })
  if (r.status === 401 || r.status === 403) throw new Fail('Garmin akzeptiert diesen Schlüssel nicht. Vielleicht ist er abgelaufen oder unvollständig kopiert.', 409)
  if (r.status === 429) throw new Fail('Garmin begrenzt gerade die Abrufe. Versuche es später erneut.', 429)
  if (!r.ok) throw new Fail(`Garmin antwortet mit Fehler ${r.status}.`, 502)
  // Die Antwort ist der Token als reiner Text, manche Antworten kommen als JSON-Zeichenkette
  const token = (await r.text()).trim().replace(/^"|"$/g, ''); if (!token) throw new Fail('Garmin hat keinen Zugang geliefert.', 502)
  return { key, token, until: Date.now() + 23 * 36e5 }
}
async function access(uid: string) {
  const t = await loadToken<Tok>(uid, 'garmin'); if (!t) throw new Fail('Garmin ist nicht verbunden.', 409)
  if (t.secret.until > Date.now() + 6e4) return t.secret.token
  const n = await exchange(t.secret.key); await saveToken(uid, 'garmin', n, { expires_at: new Date(n.until).toISOString() }); return n.token
}
async function get(token: string, path: string) {
  const r = await fetch(`${API}${path}`, { headers: { authorization: `Bearer ${token}` } })
  if (r.status === 401 || r.status === 403) throw new Fail('Der Garmin-Schlüssel ist abgelaufen oder gelöscht. Bitte einen neuen hinterlegen.', 409)
  if (r.status === 429) throw new Fail('Garmin begrenzt gerade die Abrufe. Versuche es später erneut.', 429)
  if (!r.ok) throw new Fail(`Garmin antwortet mit Fehler ${r.status}.`, 502)
  return r
}
const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
// deno-lint-ignore no-explicit-any
const map = (a: any) => {
  const start = a.startTimeGMT ? Date.parse(String(a.startTimeGMT).replace(' ', 'T').replace(/Z?$/, 'Z')) : n(a.beginTimestamp); const type = a.activityType?.typeKey ?? a.activityType ?? ''
  const z = [1, 2, 3, 4, 5].map(i => n(a[`hrTimeInZone_${i}`]) ?? 0); const run = n(a.averageRunningCadenceInStepsPerMinute); const bike = n(a.averageBikingCadenceInRevPerMinute)
  return { externalId: String(a.activityId), name: a.activityName || 'Garmin-Aktivität', sportRaw: String(type), startedAt: start, distance: n(a.distance) ? Math.round(a.distance) : null, duration: Math.round(n(a.elapsedDuration) ?? n(a.duration) ?? 0), moving: n(a.movingDuration) ? Math.round(a.movingDuration) : n(a.duration) ? Math.round(a.duration) : null, avgSpeed: n(a.averageSpeed), maxSpeed: n(a.maxSpeed), avgHr: n(a.averageHR), maxHr: n(a.maxHR), hrZones: z.some(Boolean) ? z : null, elevation: n(a.elevationGain), watts: n(a.avgPower), maxWatts: n(a.maxPower), cadence: run ? Math.round(run) : bike ? Math.round(bike) : null, kcal: n(a.calories) }
}

serve(async req => {
  if (req.method !== 'POST') throw new Fail('Nicht erlaubt.', 405)
  const u = await user(req); const b = await req.json()
  switch (b.action) {
    case 'connect': { const key = String(b.key ?? '').trim(); if (key.length < 10 || key.length > 4000 || /\s/.test(key)) throw new Fail('Das sieht nicht nach einem vollständigen Schlüssel aus.'); const t = await exchange(key); await get(t.token, '/activitylist-service/activities/search/activities?start=0&limit=1'); await saveToken(u.id, 'garmin', t, { expires_at: new Date(t.until).toISOString() }); return json({ ok: true }) }
    case 'status': { const t = await loadToken<Tok>(u.id, 'garmin'); return json({ configured: !!Deno.env.get('TOKEN_KEY'), connected: !!t }) }
    case 'sync': {
      const per = 50; const start = Math.max(0, Math.min(200, Number(b.page) || 0)) * per; const q = new URLSearchParams({ start: String(start), limit: String(per) }); if (b.after) q.set('startDate', new Date(Number(b.after) * 1000).toISOString().slice(0, 10))
      const l = await (await get(await access(u.id), `/activitylist-service/activities/search/activities?${q}`)).json(); if (!Array.isArray(l)) throw new Fail('Garmin hat unerwartet geantwortet.', 502)
      return json({ activities: l.map(map).filter(x => x.startedAt && x.duration), more: l.length === per })
    }
    case 'file': { if (!/^\d+$/.test(String(b.id))) throw new Fail('Ungültige Aktivität.'); const r = await get(await access(u.id), `/download-service/files/activity/${b.id}`); const z = new Uint8Array(await r.arrayBuffer()); if (z.length > 12e6) throw new Fail('Die Datei ist zu groß.'); return json({ zip: b64(z) }) }
    case 'disconnect': await dropToken(u.id, 'garmin'); return json({ ok: true })
  }
  throw new Fail('Unbekannte Aktion.')
})
