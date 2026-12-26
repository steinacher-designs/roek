import { db } from './db'
import { ingest, type Incoming, type IngestResult } from './cloud'
import { dayKey } from './format'
import { may } from './consent'

/** Werte aus Apple Health. Gleicher Aufbau für den Dateiimport heute und die spätere iPhone-App. */
export interface HealthSnapshot { values: { key: 'sleep' | 'hrv' | 'rhr' | 'steps' | 'kcal'; date: string; value: number }[]; workouts: Incoming[] }
/** Schnittstelle, die eine native Hülle als window.RoekHealth bereitstellt. In der Web-App gibt es sie nicht. */
export interface HealthBridge { available: () => Promise<boolean>; request: () => Promise<boolean>; read: (since: number) => Promise<HealthSnapshot> }
export const bridge = (): HealthBridge | null => (globalThis as { RoekHealth?: HealthBridge }).RoekHealth ?? null

export async function storeHealth(s: HealthSnapshot): Promise<IngestResult & { values: number }> {
  // Direkt von Garmin gelieferte Tage nicht durch Apple-Werte ersetzen
  const have = new Map((await db.body.bulkGet(s.values.map(v => `${v.key}:${v.date}`))).filter(x => !!x).map(x => [x!.id, x!.src]))
  const l = !may('health') ? [] : s.values.filter(v => have.get(`${v.key}:${v.date}`) !== 'garmin'); if (l.length) await db.body.bulkPut(l.map(v => ({ ...v, id: `${v.key}:${v.date}`, src: 'apple' })))
  await db.meta.put({ id: 'last:apple', value: Date.now() }); return { ...(await ingest(s.workouts, 'apple')), values: l.length }
}
export async function syncNative(): Promise<(IngestResult & { values: number }) | null> { const b = bridge(); if (!b || !(await b.available())) return null; const last = (await db.meta.get('last:apple'))?.value as number | undefined; return storeHealth(await b.read(last ? last - 3 * 864e5 : Date.now() - 90 * 864e5)) }

/* ---------- Export aus der Health-App ---------- */
const NAME: Record<string, string> = { Running: 'Lauf', Cycling: 'Radfahrt', Hiking: 'Wanderung', Walking: 'Spaziergang', Swimming: 'Schwimmen' }
const attr = (s: string, n: string) => new RegExp(`(?:^|\\s)${n}="([^"]*)"`).exec(s)?.[1]
/** Apple schreibt „2026-12-01 07:00:00 +0100“ */
const time = (s?: string) => (s ? Date.parse(s.replace(/^(\S+) (\S+) ([+-]\d\d)(\d\d)$/, '$1T$2$3:$4')) : NaN)
/** Liest den Export Stück für Stück, auch wenn er mehrere Gigabyte groß ist */
export class HealthReader {
  private rest = ''; private from: number
  private steps = new Map<string, Map<string, number>>(); private kcal = new Map<string, Map<string, number>>(); private avg = { rhr: new Map<string, number[]>(), hrv: new Map<string, number[]>() }; private sleep = new Map<string, [number, number][]>(); private w: { a: string; dist: number | null; hr: number | null; max: number | null; kcal: number | null } | null = null; workouts: Incoming[] = []
  constructor(days = 400) { this.from = Date.now() - days * 864e5 }
  push(text: string) {
    const t = this.rest + text; const cut = t.lastIndexOf('>') + 1; this.rest = t.slice(cut)
    for (const m of t.slice(0, cut).matchAll(/<(\/?)(Record|Workout|WorkoutStatistics)\b([^>]*)>/g)) this.tag(m[2], m[3], !!m[1])
  }
  private sum(m: Map<string, Map<string, number>>, d: string, src: string, v: number) { const x = m.get(d) ?? new Map(); x.set(src, (x.get(src) ?? 0) + v); m.set(d, x) }
  private tag(n: string, a: string, end: boolean) {
    if (n === 'Record') {
      const type = attr(a, 'type'); if (!type || !/StepCount|SleepAnalysis|RestingHeartRate|HeartRateVariabilitySDNN|ActiveEnergyBurned/.test(type)) return
      const s = time(attr(a, 'startDate')); if (!(s > this.from)) return; const e = time(attr(a, 'endDate')) || s; const v = Number(attr(a, 'value')); const src = attr(a, 'sourceName') ?? ''
      if (type.endsWith('SleepAnalysis')) { if (/Asleep/.test(attr(a, 'value') ?? '')) { const d = dayKey(e); this.sleep.set(d, [...(this.sleep.get(d) ?? []), [s, e]]) } return }
      if (!Number.isFinite(v)) return; const d = dayKey(s)
      if (type.endsWith('StepCount')) this.sum(this.steps, d, src, v); else if (type.endsWith('ActiveEnergyBurned')) this.sum(this.kcal, d, src, attr(a, 'unit') === 'kJ' ? v / 4.184 : v); else { const m = type.endsWith('RestingHeartRate') ? this.avg.rhr : this.avg.hrv; m.set(d, [...(m.get(d) ?? []), v]) }
    } else if (n === 'WorkoutStatistics') {
      if (!this.w) return; const t = attr(a, 'type') ?? ''; const sum = Number(attr(a, 'sum')); const u = attr(a, 'unit')
      if (/Distance/.test(t) && sum) this.w.dist = Math.round(sum * (u === 'mi' ? 1609.344 : u === 'm' ? 1 : 1000)); else if (/ActiveEnergy/.test(t) && sum) this.w.kcal = Math.round(u === 'kJ' ? sum / 4.184 : sum); else if (t.endsWith('IdentifierHeartRate')) { this.w.hr = Math.round(Number(attr(a, 'average'))) || null; this.w.max = Math.round(Number(attr(a, 'maximum'))) || null }
    } else if (!end) { this.w = { a, dist: null, hr: null, max: null, kcal: null }; if (a.trimEnd().endsWith('/')) this.done() } else this.done()
  }
  private done() {
    const w = this.w; this.w = null; if (!w) return; const s = time(attr(w.a, 'startDate')); const e = time(attr(w.a, 'endDate')); if (!(s > this.from) || !(e > s)) return
    const raw = (attr(w.a, 'workoutActivityType') ?? '').replace('HKWorkoutActivityType', ''); const u = attr(w.a, 'totalDistanceUnit'); const d0 = Number(attr(w.a, 'totalDistance')); const dist = w.dist ?? (d0 ? Math.round(d0 * (u === 'mi' ? 1609.344 : u === 'm' ? 1 : 1000)) : null)
    const dur = Math.round((Number(attr(w.a, 'duration')) || (e - s) / 6e4) * 60)
    this.workouts.push({ externalId: String(s), name: NAME[raw] ?? 'Training', sportRaw: raw.replace(/([a-z])([A-Z])/g, '$1_$2'), startedAt: s, duration: Math.round((e - s) / 1000), moving: dur, distance: dist, avgSpeed: dist && dur ? dist / dur : null, avgHr: w.hr, maxHr: w.max, kcal: w.kcal })
  }
  finish(): HealthSnapshot {
    const v: HealthSnapshot['values'] = []
    // Uhr und Telefon zählen dieselben Schritte: je Tag zählt nur die Quelle mit dem höchsten Wert
    const top = (m: Map<string, Map<string, number>>, key: 'steps' | 'kcal') => m.forEach((x, date) => v.push({ key, date, value: Math.round(Math.max(...x.values())) })); top(this.steps, 'steps'); top(this.kcal, 'kcal')
    for (const k of ['rhr', 'hrv'] as const) this.avg[k].forEach((x, date) => v.push({ key: k, date, value: Math.round(x.reduce((a, b) => a + b, 0) / x.length) }))
    this.sleep.forEach((l, date) => { l.sort((a, b) => a[0] - b[0]); let sum = 0; let end = 0; for (const [s, e] of l) { const from = Math.max(s, end); if (e > from) { sum += e - from; end = e } } if (sum > 18e5) v.push({ key: 'sleep', date, value: Math.round(sum / 36e4) / 10 }) })
    return { values: v, workouts: this.workouts }
  }
}
export async function readAppleExport(f: File, progress?: (p: number) => void): Promise<HealthSnapshot> {
  const r = new HealthReader(); const dec = new TextDecoder(); let read = 0; const rd = f.stream().getReader(); let found = false
  if (/\.xml$/i.test(f.name)) { for (;;) { const { done, value } = await rd.read(); if (done) break; read += value.length; r.push(dec.decode(value, { stream: true })); progress?.(read / f.size) } found = true } else {
    const { Unzip, UnzipInflate } = await import('fflate'); let err: Error | null = null
    const z = new Unzip(x => { if (!/export[^/]*\.xml$/i.test(x.name) || /cda/i.test(x.name)) return; found = true; x.ondata = (e, d) => { if (e) err = e; else r.push(dec.decode(d, { stream: true })) }; x.start() }); z.register(UnzipInflate)
    for (;;) { const { done, value } = await rd.read(); if (done) { z.push(new Uint8Array(0), true); break } read += value.length; for (let i = 0; i < value.length; i += 65536) z.push(value.subarray(i, i + 65536)); if (err) throw new Error('Das Archiv ist beschädigt.'); progress?.(read / f.size); await new Promise(ok => setTimeout(ok, 0)) }
  }
  if (!found) throw new Error('Das ist kein Export der Health-App.')
  const s = r.finish(); if (!s.values.length && !s.workouts.length) throw new Error('Im Export liegen keine passenden Werte aus dem letzten Jahr.')
  return s
}
export const HEALTH_LABEL: Record<string, [string, (v: number) => string]> = { sleep: ['Schlaf', v => `${Math.floor(v)}:${String(Math.round((v % 1) * 60)).padStart(2, '0')} h`], hrv: ['HRV', v => `${Math.round(v)} ms`], rhr: ['Ruhepuls', v => `${Math.round(v)} bpm`], steps: ['Schritte', v => Math.round(v).toLocaleString('de-DE')], kcal: ['Aktive Energie', v => `${Math.round(v)} kcal`] }
