export const uid = () => crypto.randomUUID()
export const KG_PER_LB = 0.45359237
/* Gespeichert wird immer in Kilogramm und mit voller Genauigkeit. Pfund ist nur eine Anzeige, deshalb kann hin und her Wechseln nichts verfälschen. */
export type Unit = 'kg' | 'lb'
let unit: Unit = 'kg'
let own = new Map<string, Unit>()
export const setUnit = (u: Unit) => { unit = u }
/** Eigene Einheiten einzelner Übungen, für den gewählten Trainingsort schon aufgelöst */
export const setUnits = (m: Map<string, Unit>) => { own = m }
export const unitFor = (exerciseId?: string | null): Unit => (exerciseId && own.get(exerciseId)) || unit
export const unitLabel = (u: Unit = unit) => u
export const toDisp = (kg: number, u: Unit = unit) => (u === 'lb' ? kg / KG_PER_LB : kg)
export const fromDisp = (v: number, u: Unit = unit) => (u === 'lb' ? v * KG_PER_LB : v)

/** Dezimalzahl mit Komma oder Punkt lesen. Ungültiges ergibt null. */
export function parseNum(s: string | null | undefined): number | null {
  if (s == null) return null
  let t = s.trim().replace(/\s/g, '')
  if (!t) return null
  if (/^-?\d{1,3}(\.\d{3})+,\d+$/.test(t)) t = t.replace(/\./g, '')
  t = t.replace(',', '.')
  return /^-?(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : null
}
export const num = (v: number | null | undefined, max = 2, min = 0) =>
  v == null || !Number.isFinite(v) ? '–' : new Intl.NumberFormat('de-DE', { maximumFractionDigits: max, minimumFractionDigits: min }).format(v)
export const w = (kg: number | null | undefined, u: Unit = unit) => (kg == null ? '–' : num(Math.round(toDisp(kg, u) * 100) / 100, 2))
export const kg = (v: number | null | undefined, u: Unit = unit) => `${w(v, u)} ${u}`
export const signed = (v: number, max = 2) => (v > 0 ? '+' : v < 0 ? '−' : '±') + num(Math.abs(v), max)

const p2 = (n: number) => String(Math.floor(n)).padStart(2, '0')
export const hms = (sec: number) => { const s = Math.max(0, Math.floor(sec)); return `${p2(s / 3600)}:${p2((s % 3600) / 60)}:${p2(s % 60)}` }
export const ms = (sec: number) => { const s = Math.max(0, Math.floor(sec)); return `${p2(s / 60)}:${p2(s % 60)}` }
/** 1:05:09 oder 24:31 */
export const clock = (sec: number) => { const s = Math.round(sec); return s >= 3600 ? `${Math.floor(s / 3600)}:${p2((s % 3600) / 60)}:${p2(s % 60)}` : `${Math.floor(s / 60)}:${p2(s % 60)}` }
export const hm = (sec: number) => { const m = Math.round(sec / 60); return `${Math.floor(m / 60)}:${p2(m % 60)}` }
/** „mm:ss“ oder „h:mm:ss“ in Sekunden */
export function parseClock(s: string): number | null {
  const p = s.trim().split(':').map(x => Number(x.replace(',', '.')))
  if (!s.trim() || p.some(x => !Number.isFinite(x) || x < 0)) return null
  return p.length === 1 ? p[0] * 60 : p.reduce((a, b) => a * 60 + b, 0)
}
export const pace = (secPerKm: number) => (Number.isFinite(secPerKm) && secPerKm > 0 ? `${clock(secPerKm)} /km` : '–')
export const km = (m: number | null | undefined, d = 1) => (m == null ? '–' : `${num(m / 1000, d)} km`)

export const dayKey = (d: Date | number = new Date()) => { const x = new Date(d); return `${x.getFullYear()}-${p2(x.getMonth() + 1)}-${p2(x.getDate())}` }
export const fromKey = (k: string) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d) }
export const addDays = (k: string, n: number) => { const d = fromKey(k); d.setDate(d.getDate() + n); return dayKey(d) }
export const weekday = (k: string) => (fromKey(k).getDay() + 6) % 7
export const weekStart = (k: string) => addDays(k, -weekday(k))
export const diffDays = (a: string, b: string) => Math.round((fromKey(a).getTime() - fromKey(b).getTime()) / 864e5)
export function isoWeek(k: string): { year: number; week: number } {
  const d = fromKey(k); d.setDate(d.getDate() + 3 - weekday(k))
  const y = d.getFullYear(); const j4 = dayKey(new Date(y, 0, 4))
  return { year: y, week: 1 + Math.round(diffDays(weekStart(dayKey(d)), weekStart(j4)) / 7) }
}
export const weekId = (k: string) => { const { year, week } = isoWeek(k); return `${year}-W${p2(week)}` }
export const DAYS = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag']
export const DAYS2 = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
export const dateLong = (d: number | string) => new Date(typeof d === 'string' ? fromKey(d) : d).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })
export const dateFull = (d: number | string) => new Date(typeof d === 'string' ? fromKey(d) : d).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })
export const dateShort = (d: number | string) => new Date(typeof d === 'string' ? fromKey(d) : d).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' })
export const monthName = (d: Date) => d.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })
export function ago(d: number | string): string {
  const n = diffDays(dayKey(), typeof d === 'string' ? d : dayKey(d))
  return n === 0 ? 'heute' : n === 1 ? 'gestern' : n === -1 ? 'morgen' : n < 0 ? `in ${-n} Tagen` : n < 14 ? `vor ${n} Tagen` : n < 60 ? `vor ${Math.round(n / 7)} Wochen` : `vor ${Math.round(n / 30.4)} Monaten`
}
export const plural = (n: number, one: string, many: string) => `${num(n, 0)} ${n === 1 ? one : many}`
