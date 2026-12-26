import { b64, dropToken, Fail, json, loadToken, saveToken, serve, TOKEN_KEY, user } from '../_shared/util.ts'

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

/* Gesundheitswerte. Übernommen wird nur, was Garmin tatsächlich liefert, alles andere bleibt leer. */
// deno-lint-ignore no-explicit-any
function deep(o: any, keys: RegExp, depth = 0): number | null { if (!o || typeof o !== 'object' || depth > 4) return null; for (const [k, v] of Object.entries(o)) if (keys.test(k) && n(v) != null) return v as number; for (const v of Object.values(o)) if (v && typeof v === 'object' && !Array.isArray(v)) { const x = deep(v, keys, depth + 1); if (x != null) return x } return null }
// deno-lint-ignore no-explicit-any
const rows = (j: any): any[] => (Array.isArray(j) ? j : j && typeof j === 'object' ? (Object.values(j).find(v => Array.isArray(v) && v.length && typeof v[0] === 'object') as any[]) ?? [] : [])
// deno-lint-ignore no-explicit-any
const dayOf = (o: any): string | null => { const v = o?.calendarDate ?? o?.date ?? o?.dailySleepDTO?.calendarDate ?? o?.summaryDate; return /^\d{4}-\d\d-\d\d/.test(String(v)) ? String(v).slice(0, 10) : null }
// deno-lint-ignore no-explicit-any
const score = (o: any) => { const s = o?.sleepScores ?? o?.dailySleepDTO?.sleepScores; return n(s?.overall?.value) ?? n(s?.overall) ?? n(o?.sleepScore) ?? n(o?.overallSleepScore?.value) }
/** Höchster Stand des Tages, also wie weit die Nacht aufgeladen hat */
// deno-lint-ignore no-explicit-any
const battery = (o: any) => n(o?.bodyBattery?.maxValue) ?? n(o?.bodyBatteryHighestValue) ?? deep(o?.bodyBattery, /^(maxValue|highestValue)$/)
async function health(token: string, from: string, to: string, more: boolean) {
  const out: { key: string; date: string; value: number }[] = []; const failed: string[] = []
  const part = async (name: string, path: string, read: (o: unknown) => [string, number | null, number, number][]) => {
    try { for (const o of rows(await (await get(token, path)).json())) { const d = dayOf(o); if (d) for (const [key, v, lo, hi] of read(o)) if (v != null && v >= lo && v <= hi) out.push({ key, date: d, value: Math.round(v * 10) / 10 }) } } catch (e) { if (e instanceof Fail && (e.status === 409 || e.status === 429)) throw e; failed.push(name) }
  }
  await part('Schlaf', `/sleep-service/sleep/dailySleepSummariesByDate?startDate=${from}&endDate=${to}`, o => { const s = deep(o, /^(sleepTimeSeconds|totalSleepSeconds|totalSleepTimeInSeconds|sleepTimeInSeconds|durationInSeconds)$/); return [['sleep', s == null ? null : s / 3600, 0.5, 20], ...(more ? [['score', score(o), 1, 100] as [string, number | null, number, number]] : [])] })
  await part('HRV', `/hrv-service/hrv/daily/${from}/${to}`, o => [['hrv', deep(o, /^(lastNightAvg|lastNightAverage|nightlyAvg)$/), 1, 400]])
  await part('Tageswerte', `/usersummary-service/v2/dailysummaries?startDate=${from}&endDate=${to}`, o => [['rhr', deep(o, /^(restingHeartRate|restingHeartRateInBeatsPerMinute|resting|restingValue)$/), 20, 150], ['steps', deep(o, /^(totalSteps|steps|stepsCount)$/), 0, 200000], ...(more ? [['bb', battery(o), 5, 100] as [string, number | null, number, number]] : [])])
  // Stress und Body Battery nur nach Einwilligung in ADAPT
  if (more) await part('Stress', `/usersummary-service/stats/stress/daily/${from}/${to}`, o => [['stress', deep(o, /^(overallStressLevel|averageStressLevel|avgStressLevel)$/), 1, 100]])
  return { values: out, failed }
}

serve(async req => {
  if (req.method !== 'POST') throw new Fail('Nicht erlaubt.', 405)
  const u = await user(req); const b = await req.json()
  switch (b.action) {
    case 'connect': { const key = String(b.key ?? '').trim(); if (key.length < 10 || key.length > 4000 || /\s/.test(key)) throw new Fail('Das sieht nicht nach einem vollständigen Schlüssel aus.'); const t = await exchange(key); await get(t.token, '/activitylist-service/activities/search/activities?start=0&limit=1'); await saveToken(u.id, 'garmin', t, { expires_at: new Date(t.until).toISOString() }); return json({ ok: true }) }
    case 'status': { const t = await loadToken<Tok>(u.id, 'garmin'); return json({ configured: !!TOKEN_KEY, connected: !!t, partner: !!Deno.env.get('GARMIN_CLIENT_ID') }) }
    case 'sync': {
      const per = 50; const start = Math.max(0, Math.min(200, Number(b.page) || 0)) * per; const q = new URLSearchParams({ start: String(start), limit: String(per) }); if (b.after) q.set('startDate', new Date(Number(b.after) * 1000).toISOString().slice(0, 10))
      const l = await (await get(await access(u.id), `/activitylist-service/activities/search/activities?${q}`)).json(); if (!Array.isArray(l)) throw new Fail('Garmin hat unerwartet geantwortet.', 502)
      return json({ activities: l.map(map).filter(x => x.startedAt && x.duration), more: l.length === per })
    }
    case 'health': { const ok = (x: unknown) => /^\d{4}-\d\d-\d\d$/.test(String(x)); if (!ok(b.from) || !ok(b.to)) throw new Fail('Ungültiger Zeitraum.'); return json(await health(await access(u.id), b.from, b.to, b.more === true)) }
    case 'file': { if (!/^\d+$/.test(String(b.id))) throw new Fail('Ungültige Aktivität.'); const r = await get(await access(u.id), `/download-service/files/activity/${b.id}`); const z = new Uint8Array(await r.arrayBuffer()); if (z.length > 12e6) throw new Fail('Die Datei ist zu groß.'); return json({ zip: b64(z) }) }
    case 'disconnect': await dropToken(u.id, 'garmin'); return json({ ok: true })
  }
  throw new Fail('Unbekannte Aktion.')
})
