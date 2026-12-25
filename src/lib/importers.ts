import type { Activity, Sport, TrackPoint } from './types'
import { dayKey, uid } from './format'
import { BEST_DIST } from './stats'

const R = 6371000; const rad = (d: number) => (d * Math.PI) / 180
export function haversine(a: TrackPoint, b: TrackPoint): number {
  const dLat = rad(b.lat! - a.lat!); const dLon = rad(b.lon! - a.lon!)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat!)) * Math.cos(rad(b.lat!)) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}
export interface Parsed { activity: Activity; points: TrackPoint[] }
export const sportOf = (s: string | undefined | null): Sport => (/run|lauf|jog|treadmill/i.test(s ?? '') ? 'run' : /bik|cycl|ride|rad|spinning/i.test(s ?? '') ? 'ride' : 'other')
/** Klarname der Sportart für alles außer Laufen und Radfahren */
const KIND: [RegExp, string][] = [[/hik|wander|mountaineer/i, 'Wandern'], [/swim|schwimm/i, 'Schwimmen'], [/walk|gehen|spazier/i, 'Gehen'], [/backcountry|touring_ski/i, 'Skitour'], [/nordic|cross_country_ski|langlauf/i, 'Langlaufen'], [/snowboard/i, 'Snowboarden'], [/snowshoe/i, 'Schneeschuhwandern'], [/ski/i, 'Skifahren'], [/row|ruder/i, 'Rudern'], [/climb|boulder|kletter/i, 'Klettern'], [/kayak|canoe|paddl/i, 'Paddeln'], [/elliptical/i, 'Crosstrainer'], [/stair/i, 'Treppensteigen'], [/skat/i, 'Skaten'], [/tennis|padel|squash|badminton|pickleball/i, 'Racketsport'], [/soccer|football|basketball|handball|volleyball|hockey/i, 'Ballsport'], [/golf/i, 'Golf'], [/hiit|interval_training|crossfit/i, 'Intervalltraining'], [/yoga|pilates|mobility|stretch/i, 'Yoga und Beweglichkeit'], [/surf|sail|kite/i, 'Wassersport'], [/danc|tanz/i, 'Tanzen'], [/box|martial/i, 'Kampfsport']]
export const kindOf = (s: string | undefined | null): string | null => (sportOf(s) !== 'other' ? null : KIND.find(([r]) => r.test(s ?? ''))?.[1] ?? null)
export const isStrength = (s: string | undefined | null) => /strength|weight_?training|weighttraining|krafttraining/i.test(s ?? '')
export const SOURCE: Record<Activity['source'], string> = { manual: 'Von Hand eingetragen', live: 'Mit RØK gestoppt', file: 'Aus Datei', strava: 'Strava', garmin: 'Garmin', apple: 'Apple Health' }
const SPORT_NAME: Record<Sport, string> = { run: 'Lauf', ride: 'Radfahrt', other: 'Aktivität', strength: 'Krafttraining' }

/** Kennzahlen aus der Aufzeichnung ableiten. Nur vorhandene Messwerte, nichts wird geschätzt. */
export function derive(points: TrackPoint[], maxHr?: number | null) {
  const pts = points.filter(p => Number.isFinite(p.t)).sort((a, b) => a.t - b.t)
  let d = 0; let last: TrackPoint | null = null
  const hasD = pts.some(p => p.d != null)
  const dist = pts.map(p => {
    if (hasD) d = p.d ?? d
    else if (p.lat != null && p.lon != null) { if (last) d += haversine(last, p); last = p }
    return d
  })
  const dur = pts.length > 1 ? (pts[pts.length - 1].t - pts[0].t) / 1000 : 0
  let moving = 0; let maxSpeed = 0
  for (let i = 1; i < pts.length; i++) { const dt = (pts[i].t - pts[i - 1].t) / 1000; const v = dt > 0 ? (dist[i] - dist[i - 1]) / dt : 0; if (v > 0.5 && dt < 30) moving += dt }
  for (let i = 0, j = 0; i < pts.length; i++) { while (j < pts.length - 1 && pts[j].t - pts[i].t < 5000) j++; const dt = (pts[j].t - pts[i].t) / 1000; if (dt >= 5 && dt < 30) maxSpeed = Math.max(maxSpeed, (dist[j] - dist[i]) / dt) }
  // Höhenmeter mit 3-m-Schwelle gegen Messrauschen
  let up = 0; let base: number | null = null; const ele = pts.filter(p => p.ele != null)
  for (const p of ele) { if (base == null) base = p.ele!; else if (p.ele! > base + 3) { up += p.ele! - base; base = p.ele! } else if (p.ele! < base - 3) base = p.ele! }
  const avg = (f: (p: TrackPoint) => number | undefined, skip0 = false) => { const v = pts.map(f).filter((x): x is number => x != null && (!skip0 || x > 0)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null }
  const hrs = pts.map(p => p.hr).filter((x): x is number => !!x)
  let zones: number[] | null = null
  if (maxHr && hrs.length) { zones = [0, 0, 0, 0, 0]; for (let i = 1; i < pts.length; i++) { const h = pts[i].hr; const dt = (pts[i].t - pts[i - 1].t) / 1000; if (h && dt < 30) zones[Math.min(4, Math.max(0, Math.floor((h / maxHr) * 10) - 5))] += dt } }
  const best: Record<string, number> = {}
  for (const D of BEST_DIST) { if (d < D) continue; let j = 0; let b = Infinity; for (let i = 0; i < pts.length; i++) { while (j < pts.length && dist[j] - dist[i] < D) j++; if (j >= pts.length) break; const over = (dist[j] - dist[i] - D) / Math.max(1e-6, dist[j] - dist[j - 1]); b = Math.min(b, (pts[j].t - pts[i].t) / 1000 - Math.max(0, over) * ((pts[j].t - pts[j - 1].t) / 1000)) } if (Number.isFinite(b)) best[String(D)] = Math.round(b) }
  const splits: { distance: number; duration: number }[] = []
  for (let k = 1, s0 = pts[0]?.t ?? 0, i = 0; k * 1000 <= d + 1 && i < pts.length; i++) if (dist[i] >= k * 1000) { splits.push({ distance: 1000, duration: (pts[i].t - s0) / 1000 }); s0 = pts[i].t; k++ }
  return {
    distance: d > 0 ? Math.round(d) : null, duration: Math.round(dur), moving: moving > 0 ? Math.round(moving) : null, maxSpeed: maxSpeed || null,
    elevation: ele.length ? Math.round(up) : null, avgHr: hrs.length ? Math.round(avg(p => p.hr, true)!) : null, maxHr: hrs.length ? Math.max(...hrs) : null,
    watts: avg(p => p.w) != null ? Math.round(avg(p => p.w)!) : null, cadence: avg(p => p.c, true) != null ? Math.round(avg(p => p.c, true)!) : null, hrZones: zones, best, splits,
  }
}
export function thin(points: TrackPoint[], max = 1500): TrackPoint[] { if (points.length <= max) return points; const k = points.length / max; return Array.from({ length: max }, (_, i) => points[Math.floor(i * k)]) }
function build(points: TrackPoint[], sport: Sport, name: string | null, maxHr?: number | null, over: Partial<Activity> = {}): Parsed {
  if (!points.length && !over.duration) throw new Error('Die Datei enthält keine Aufzeichnung.')
  const m = derive(points, maxHr); const startedAt = over.startedAt ?? points[0].t
  const clean = Object.fromEntries(Object.entries(over).filter(([, v]) => v != null))
  const a: Activity = { id: uid(), sport, name: name || (over as { kind?: string }).kind || SPORT_NAME[sport], startedAt, day: dayKey(startedAt), source: 'file', hasTrack: points.length > 1, ...m, ...clean } as Activity
  a.avgSpeed ??= a.distance && (a.moving ?? a.duration) ? a.distance / (a.moving ?? a.duration)! : null
  return { activity: a, points: thin(points) }
}
const xml = (s: string) => { const d = new DOMParser().parseFromString(s, 'application/xml'); if (d.getElementsByTagName('parsererror').length) throw new Error('Die Datei ist beschädigt oder kein gültiges XML.'); return d }
const by = (e: Element | Document, n: string) => [...e.getElementsByTagNameNS('*', n)]
const val = (e: Element, n: string) => { const t = by(e, n)[0]?.textContent; const v = t == null || t.trim() === '' ? NaN : Number(t); return Number.isFinite(v) ? v : undefined }

export function parseGpx(text: string, maxHr?: number | null): Parsed {
  const d = xml(text)
  const pts = by(d, 'trkpt').map(p => ({ t: Date.parse(by(p, 'time')[0]?.textContent ?? ''), lat: Number(p.getAttribute('lat')), lon: Number(p.getAttribute('lon')), ele: val(p, 'ele'), hr: val(p, 'hr'), c: val(p, 'cad'), w: val(p, 'power') })).filter(p => Number.isFinite(p.t))
  if (!pts.length) throw new Error('Die GPX-Datei enthält keine Punkte mit Zeitstempel.')
  const trk = by(d, 'trk')[0]
  return build(pts, sportOf(trk && [...trk.children].find(c => c.localName === 'type')?.textContent), (trk && [...trk.children].find(c => c.localName === 'name')?.textContent) || null, maxHr)
}
export function parseTcx(text: string, maxHr?: number | null): Parsed {
  const d = xml(text); const act = by(d, 'Activity')[0]; if (!act) throw new Error('Die TCX-Datei enthält keine Aktivität.')
  const pts: TrackPoint[] = by(act, 'Trackpoint').map(p => ({ t: Date.parse(by(p, 'Time')[0]?.textContent ?? ''), lat: val(p, 'LatitudeDegrees'), lon: val(p, 'LongitudeDegrees'), ele: val(p, 'AltitudeMeters'), d: val(p, 'DistanceMeters'), hr: by(p, 'HeartRateBpm')[0] ? val(by(p, 'HeartRateBpm')[0], 'Value') : undefined, c: val(p, 'Cadence') ?? val(p, 'RunCadence'), w: val(p, 'Watts') })).filter(p => Number.isFinite(p.t))
  const laps = by(act, 'Lap').map(l => { const kid = (n: string) => { const c = [...l.children].find(x => x.localName === n); return c ? Number(c.textContent) : 0 }; const hr = [...l.children].find(x => x.localName === 'AverageHeartRateBpm'); return { duration: kid('TotalTimeSeconds'), distance: kid('DistanceMeters'), avgHr: hr ? val(hr, 'Value') ?? null : null, kcal: kid('Calories') } })
  const start = Date.parse([...act.children].find(c => c.localName === 'Id')?.textContent ?? '') || pts[0]?.t
  const sum = (f: (l: (typeof laps)[0]) => number) => laps.reduce((a, l) => a + f(l), 0)
  return build(pts, sportOf(act.getAttribute('Sport')), null, maxHr, { startedAt: start, duration: Math.round(sum(l => l.duration)) || undefined, distance: Math.round(sum(l => l.distance)) || undefined, kcal: sum(l => l.kcal) || undefined, laps: laps.map(({ kcal: _k, ...l }) => l) })
}
export async function parseFit(buf: ArrayBuffer, maxHr?: number | null): Promise<Parsed> {
  const mod = await import('fit-file-parser'); const Fit = ((mod.default as { default?: unknown }).default ?? mod.default) as typeof mod.default
  const p = new Fit({ force: true, speedUnit: 'm/s', lengthUnit: 'm', mode: 'list' })
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const r: any = await new Promise((ok, no) => p.parse(buf as never, (e, d) => (e ? no(new Error('Die FIT-Datei konnte nicht gelesen werden.')) : ok(d))))
  const T = (x: unknown) => new Date(x as string).getTime()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pts: TrackPoint[] = (r.records ?? []).map((x: any) => ({ t: T(x.timestamp), lat: x.position_lat, lon: x.position_long, ele: x.enhanced_altitude ?? x.altitude, hr: x.heart_rate, d: x.distance, w: x.power, c: x.cadence })).filter((x: TrackPoint) => Number.isFinite(x.t))
  const s = r.sessions?.[0] ?? {}
  if (!pts.length && !s.total_timer_time) throw new Error('Die FIT-Datei enthält keine Aktivität.')
  const sport = sportOf(s.sport ?? r.sports?.[0]?.sport); const cad = s.avg_running_cadence ?? s.avg_cadence
  const dbl = sport === 'run' ? 2 : 1
  if (sport === 'run') pts.forEach(x => { if (x.c) x.c *= 2 })
  return build(pts, sport, null, maxHr, {
    startedAt: s.start_time ? T(s.start_time) : undefined, duration: s.total_elapsed_time ? Math.round(s.total_elapsed_time) : undefined, moving: s.total_timer_time ? Math.round(s.total_timer_time) : undefined, distance: s.total_distance ? Math.round(s.total_distance) : undefined,
    avgSpeed: s.enhanced_avg_speed ?? s.avg_speed, maxSpeed: s.enhanced_max_speed ?? s.max_speed, avgHr: s.avg_heart_rate, maxHr: s.max_heart_rate, elevation: s.total_ascent, watts: s.avg_power, maxWatts: s.max_power, cadence: cad ? Math.round(cad * dbl) : undefined, kcal: s.total_calories,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    laps: (r.laps ?? []).map((l: any) => ({ distance: l.total_distance ?? 0, duration: l.total_timer_time ?? l.total_elapsed_time ?? 0, avgHr: l.avg_heart_rate ?? null })),
  } as Partial<Activity>)
}
export async function parseFile(f: { name: string; arrayBuffer: () => Promise<ArrayBuffer> }, maxHr?: number | null): Promise<Parsed[]> {
  const buf = await f.arrayBuffer(); const n = f.name.toLowerCase(); const text = () => new TextDecoder().decode(buf)
  if (n.endsWith('.zip')) {
    const { unzipSync } = await import('fflate'); const files = unzipSync(new Uint8Array(buf)); const out: Parsed[] = []
    for (const [k, v] of Object.entries(files)) if (/\.(fit|gpx|tcx)$/i.test(k)) out.push(...(await parseFile({ name: k, arrayBuffer: async () => v.slice().buffer as ArrayBuffer }, maxHr)))
    if (!out.length) throw new Error('Im ZIP-Archiv liegt keine FIT-, GPX- oder TCX-Datei.')
    return out
  }
  if (n.endsWith('.gz')) { const { gunzipSync } = await import('fflate'); return parseFile({ name: n.slice(0, -3), arrayBuffer: async () => gunzipSync(new Uint8Array(buf)).slice().buffer as ArrayBuffer }, maxHr) }
  if (n.endsWith('.fit')) return [await parseFit(buf, maxHr)]
  if (n.endsWith('.tcx')) return [parseTcx(text(), maxHr)]
  if (n.endsWith('.gpx')) return [parseGpx(text(), maxHr)]
  throw new Error('Unterstützt werden FIT, GPX, TCX sowie ZIP- und GZ-Archive davon.')
}
