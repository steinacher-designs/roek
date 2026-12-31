import type { AdaptCfg, BodyEntry, Settings } from './types'
import { everyday, history, median, performance, readiness, spread, total, val, zoneOfPulse, type Index, type Learned, type Ready } from './adapt'
import { addDays, dayKey, diffDays, hm, num, plural } from './format'

/* Erholung, Belastung, Schlaf und Tagebuch. Die Regeneration selbst kommt immer aus adapt.ts, damit es nur einen Wert gibt.
   Fehlende Tage bleiben leer und zählen nirgends als null. */
export interface Habit { id: string; name: string }
export interface VitalCfg { home: boolean; journal: boolean; /** Kurze Empfehlung auf der Bandseite */ tip: boolean; items: string[]; own: Habit[]; /** Schlafbedarf in Stunden, null: aus der Empfehlung */ need: number | null; wake: string | null }
export const DEFAULT_VITAL: VitalCfg = { home: true, journal: false, tip: true, items: ['coffee', 'alcohol', 'stress'], own: [], need: null, wake: null }
export const vitalCfg = (s: Pick<Settings, 'vital'>): VitalCfg => ({ ...DEFAULT_VITAL, ...s.vital })
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / (l.length || 1)
const sd = (l: number[]) => { const m = mean(l); return Math.sqrt(mean(l.map(v => (v - m) ** 2))) }

/* ---------- Belastung ---------- */
/** Skala 0 bis 20. Jeder weitere Punkt braucht mehr als der davor. */
export const scale = (load: number) => Math.round(200 * (1 - Math.exp(-load / 20))) / 10
export interface Strain { score: number; load: number; muscle: number; cardio: number; move: number; /** Üblicher Trainingstag */ usual: number | null; target: [number, number] | null }
export function usualLoad(ix: Index, day: string): number | null { const l = Array.from({ length: 42 }, (_, i) => ix.load.get(addDays(day, -i - 1))).filter(x => !!x && x.strength + x.endurance >= 3).map(x => x!.strength + x!.endurance + x!.cv + x!.move); return l.length >= 8 ? median(l) : null }
/** Tagesziel aus der eigenen üblichen Belastung und der heutigen Bereitschaft. Die Grenzen sind dieselben wie bei ADAPT, und nach oben gibt es keinen Aufschlag. */
export function strain(ix: Index, day: string, ready?: Ready | null): Strain {
  const l = ix.load.get(day); const load = total(ix, day); const usual = usualLoad(ix, day); const s = ready?.score; const f = s == null || s >= 62 ? 1 : s >= 48 ? 0.8 : s >= 32 ? 0.6 : 0.35
  return { score: scale(load), load, muscle: l?.strength ?? 0, cardio: (l?.endurance ?? 0) + (l?.cv ?? 0), move: l?.move ?? 0, usual, target: usual == null ? null : [scale(usual * f * 0.8), scale(usual * f * 1.1)] }
}
/** Minuten je Pulszone, 30 Sekunden je Wert */
export function zones(hr: number[] | undefined, maxHr: number | null): number[] | null { if (!hr?.length || !maxHr) return null; const z = [0, 0, 0, 0, 0]; let n = 0; for (const v of hr) { const k = zoneOfPulse(v, maxHr); if (v) n++; if (k >= 0) z[k] += 0.5 } return n >= 4 ? z : null }
export const ZONES = ['Sehr leicht', 'Leicht', 'Mittel', 'Hart', 'Sehr hart']
/** Wie weit der Puls in der ersten Minute nach einem Satz sinkt. Braucht mindestens vier Sätze mit Messwerten. */
export function pulseDrop(startedAt: number, hr: number[] | undefined, doneAt: number[]): number | null { if (!hr) return null; const d = doneAt.flatMap(t => { const i = Math.floor((t - startedAt) / 30e3); const top = Math.max(hr[i] ?? 0, hr[i + 1] ?? 0); const low = hr[i + 3]; return top && low ? [top - low] : [] }); return d.length >= 4 ? Math.round(median(d)) : null }

/* ---------- Schlaf ---------- */
export interface Night { day: string; h: number; bed: number | null; wake: number | null; eff: number | null }
/** Minuten seit 18 Uhr, damit Zeiten vor und nach Mitternacht vergleichbar sind */
export const clockOf = (min: number) => { const m = (((Math.round(min) + 18 * 60) % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` }
export const minOf = (t: string) => { const [h, m] = t.split(':').map(Number); return (h * 60 + m - 18 * 60 + 1440) % 1440 }
export function night(ix: Index, day: string): Night | null { const h = val(ix, 'c:sleep', day) ?? val(ix, 'sleep', day); return h == null ? null : { day, h, bed: val(ix, 'bed', day), wake: val(ix, 'wake', day), eff: val(ix, 'eff', day) } }
export const nights = (ix: Index, day: string, n: number) => Array.from({ length: n }, (_, i) => night(ix, addDays(day, -i))).filter((x): x is Night => !!x)
export interface Need { base: number; load: number; debt: number; nap: number; total: number }
/** Schlafdefizit der letzten sieben gemessenen Nächte. Längere Nächte gleichen zur Hälfte aus. */
export function debt(ix: Index, day: string, base: number): number | null { const l = nights(ix, day, 7); if (l.length < 4) return null; let d = 0; for (const x of [...l].reverse()) d = Math.max(0, d + (x.h < base ? base - x.h : (base - x.h) * 0.5)); return Math.round(Math.min(d, 12) * 10) / 10 }
/** Erwachsene sollten sieben Stunden oder mehr schlafen (AASM und SRS 2015). RØK beginnt bei acht Stunden, du kannst das ändern. */
export function sleepNeed(ix: Index, day: string, c: VitalCfg): Need { const base = c.need ?? 8; const u = usualLoad(ix, day); const l = u ? clamp((total(ix, day) / u - 1) * 0.5, 0, 0.5) : 0; const d = Math.min(0.75, (debt(ix, day, base) ?? 0) / 4); const nap = Math.min(1, val(ix, 'nap', day) ?? 0); return { base, load: l, debt: d, nap, total: Math.max(base - 1, base + l + d - nap) } }
/** 100 bei gleichbleibenden Zeiten, 0 ab zwei Stunden üblicher Schwankung */
export function regularity(ix: Index, day: string): number | null { const l = nights(ix, day, 14).filter(x => x.bed != null && x.wake != null); if (l.length < 5) return null; const s = (sd(l.map(x => x.bed!)) + sd(l.map(x => x.wake!))) / 2; return Math.round(clamp(100 - ((s - 15) / 105) * 100, 0, 100)) }
export interface SleepScore { score: number; parts: { label: string; v: number; w: number; text: string }[] }
/** Dauer zählt am meisten. Fehlt ein Teil, verteilt sich sein Gewicht auf die anderen. */
export function sleepScore(ix: Index, day: string, c: VitalCfg): SleepScore | null {
  const n = night(ix, day); if (!n) return null; const need = sleepNeed(ix, addDays(day, -1), c).total; const reg = regularity(ix, day)
  const parts = [{ label: 'Dauer', v: Math.min(100, (n.h / need) * 100), w: 0.7, text: `${hm(n.h * 3600)} von ${hm(need * 3600)} h` }, ...(reg == null ? [] : [{ label: 'Regelmäßigkeit', v: reg, w: 0.2, text: reg >= 75 ? 'Ähnliche Zeiten' : reg >= 45 ? 'Etwas wechselnde Zeiten' : 'Sehr wechselnde Zeiten' }]), ...(n.eff == null ? [] : [{ label: 'Ruhe', v: clamp((n.eff - 60) * 2.5, 0, 100), w: 0.1, text: `${num(n.eff, 0)} % der Zeit ruhig` }])]
  const w = parts.reduce((a, p) => a + p.w, 0); return { score: Math.round(parts.reduce((a, p) => a + p.v * p.w, 0) / w), parts }
}
/** Schlafenszeit für heute Abend. Aufstehzeit: eigene Angabe, sonst Wecker, sonst übliche Zeit. */
export function bedtime(ix: Index, day: string, c: VitalCfg, alarm?: string | null): { at: number; wake: number; from: 'own' | 'alarm' | 'usual'; need: Need } | null { const need = sleepNeed(ix, day, c); const l = nights(ix, day, 14).filter(x => x.wake != null).map(x => x.wake!); const w = c.wake ? [minOf(c.wake), 'own'] as const : alarm ? [minOf(alarm), 'alarm'] as const : l.length >= 5 ? [median(l), 'usual'] as const : null; return w && { at: w[0] - need.total * 60 - 15, wake: w[0], from: w[1], need } }

/* ---------- Normalbereiche ---------- */
export interface Normal { key: string; label: string; v: number | null; day: string | null; lo: number; hi: number; n: number; fmt: (v: number) => string; state: 'in' | 'low' | 'high' | null }
const MON: [string, string, number, (v: number) => string][] = [['rhr', 'Ruhepuls', 2.5, v => `${num(v, 0)} bpm`], ['hrv', 'HRV', 5, v => `${num(v, 0)} ms`], ['sleep', 'Schlaf', 0.6, v => `${hm(v * 3600)} h`], ['steps', 'Schritte', 1200, v => num(v, 0)], ['amin', 'Aktive Minuten', 10, v => `${num(v, 0)} min`], ['stress', 'Stress', 6, v => num(v, 0)], ['bb', 'Body Battery', 8, v => num(v, 0)]]
/** Üblicher Bereich aus den letzten 45 Tagen, erst ab 14 Messwerten. Nur Größen, die eine Quelle wirklich liefert. */
export function normals(ix: Index, day: string): Normal[] { return MON.flatMap(([key, label, floor, fmt]) => { const m = ix.by.get(key); if (!m?.size) return []; const at = [...m.keys()].filter(k => k <= day).sort().pop() ?? null; const now = at && diffDays(day, at) <= 1 ? at : null; const v = now ? m.get(now)!.value : null; const l = history(ix, key, now ?? day); if (v == null && !l.length) return []; const c = l.length ? median(l) : 0; const s = Math.max(2 * spread(l, c), floor); const ok = l.length >= 14; const lo = Math.max(0, c - s); const hi = c + s; return [{ key, label, v, day: now, lo, hi, n: l.length, fmt, state: !ok || v == null || (now === dayKey() && (key === 'steps' || key === 'amin')) ? null : v < lo ? 'low' : v > hi ? 'high' : 'in' }] }) }

/* ---------- Tagebuch ---------- */
export const HABITS: Record<string, { name: string; opts: [number, string][]; yes: (v: number) => boolean; when: string }> = {
  coffee: { name: 'Koffein nach 14 Uhr', opts: [[0, 'Nein'], [1, 'Ja']], yes: v => v > 0, when: 'Nach Koffein am Nachmittag' }, alcohol: { name: 'Alkohol', opts: [[0, 'Keiner'], [1, 'Wenig'], [2, 'Mehr']], yes: v => v > 0, when: 'Nach Alkohol' }, stress: { name: 'Stress', opts: [[1, 'Wenig'], [2, 'Normal'], [3, 'Viel']], yes: v => v === 3, when: 'Nach stressigen Tagen' },
  food: { name: 'Ernährung', opts: [[1, 'Unausgewogen'], [2, 'Normal'], [3, 'Ausgewogen']], yes: v => v === 3, when: 'Nach ausgewogenem Essen' }, water: { name: 'Genug getrunken', opts: [[0, 'Nein'], [1, 'Ja']], yes: v => v > 0, when: 'Wenn du genug getrunken hast' }, sore: { name: 'Muskelkater', opts: [[1, 'Keiner'], [2, 'Etwas'], [3, 'Deutlich']], yes: v => v >= 2, when: 'Mit Muskelkater' },
}
/** Muskelkater steht im Check-in von ADAPT und wird nicht doppelt gefragt */
export const habitKey = (id: string) => (id === 'sore' ? 'c:sore' : `j:${id}`)
export interface Link { id: string; text: string; yes: number; no: number; flat: boolean; size: number }
const MIN = 6
/** Vergleicht den Tag nach einer Gewohnheit mit dem Tag danach ohne sie. Erst ab 21 Einträgen und je sechs Tagen auf beiden Seiten. */
export function links(ix: Index, body: BodyEntry[], c: VitalCfg, cfg: AdaptCfg, k?: Learned | null, day = dayKey()): { list: Link[]; need: number } {
  const from = addDays(day, -180); const perf = performance(ix, day).perf; const ready = new Map<string, number | null>(); const rd = (d: string) => { if (!ready.has(d)) ready.set(d, readiness(ix, d, cfg, k).score); return ready.get(d)! }; const out: Link[] = []; let need = 21
  const OUT: { id: string; label: string; min: number; get: (d: string) => number | null; say: (v: number) => string }[] = [
    { id: 'sleep', label: 'Schlafdauer', min: 0.25, get: d => night(ix, d)?.h ?? null, say: v => `${num(Math.abs(v) * 60, 0)} min ${v < 0 ? 'weniger' : 'mehr'} Schlaf` }, { id: 'ready', label: 'Regeneration', min: 4, get: rd, say: v => `die Regeneration um ${num(Math.abs(v), 0)} Punkte ${v < 0 ? 'niedriger' : 'höher'}` },
    { id: 'rhr', label: 'Ruhepuls', min: 1.5, get: d => val(ix, 'rhr', d), say: v => `der Ruhepuls um ${num(Math.abs(v), 0)} Schläge ${v < 0 ? 'niedriger' : 'höher'}` }, { id: 'hrv', label: 'HRV', min: 3, get: d => val(ix, 'hrv', d), say: v => `die HRV um ${num(Math.abs(v), 0)} ms ${v < 0 ? 'niedriger' : 'höher'}` },
    { id: 'perf', label: 'Kraftleistung', min: 1.5, get: d => { const p = perf.get(d); return p ? clamp(mean(p), -0.12, 0.12) * 100 : null }, say: v => `die Kraftleistung um ${num(Math.abs(v), 1)} % ${v < 0 ? 'niedriger' : 'höher'}` },
  ]
  for (const id of [...c.items, ...c.own.map(o => `own:${o.id}`)]) {
    const h = HABITS[id]; const own = c.own.find(o => `own:${o.id}` === id); const e = body.filter(b => b.key === habitKey(id) && b.date >= from && b.date < day); if (!h && !own) continue; need = Math.min(need, Math.max(0, 21 - e.length)); if (e.length < 21) continue
    const yes = h?.yes ?? ((v: number) => v > 0); const when = h?.when ?? `An Tagen nach „${own!.name}“`
    for (const o of OUT) { const a: number[] = []; const b: number[] = []; for (const x of e) { const v = o.get(addDays(x.date, 1)); if (v != null) (yes(x.value) ? a : b).push(v) } if (a.length < MIN || b.length < MIN) continue; const d = mean(a) - mean(b); const s = Math.sqrt((sd(a) ** 2 + sd(b) ** 2) / 2) || 1; const size = Math.abs(d) / s; const flat = size < 0.5 || Math.abs(d) < o.min; out.push({ id: `${id}:${o.id}`, yes: a.length, no: b.length, flat, size, text: flat ? `${when}: ${o.label} etwa wie sonst.` : o.id === 'sleep' ? `${when} im Schnitt ${o.say(d)}.` : `${when} war ${o.say(d)}.` }) }
  }
  return { list: out.sort((a, b) => Number(a.flat) - Number(b.flat) || b.size - a.size), need }
}
/** Ein Satz für den Tag. Er folgt derselben Grenze wie der Vorschlag von ADAPT. */
export function advice(r: Ready | null, s: Strain, today: { planned: string | null; done: boolean }, brief = false): string {
  if (!r || r.score == null) return 'Noch zu wenig Daten für eine Empfehlung.'; const t = s.target; const range = t && !brief ? ` Passend wären ${num(t[0], 0)} bis ${num(t[1], 0)}.` : ''
  if (t && s.score > t[1]) return 'Für heute ist es genug. Zeit für Erholung.'; if (today.done) return t && s.score >= t[0] ? 'Die Belastung passt zu deiner Erholung.' : `Heute war die Belastung niedriger als üblich.`
  return r.score >= 62 ? `${today.planned ? `${today.planned} wie geplant.` : 'Du bist bereit für ein normales Training.'}${range}` : r.score >= 48 ? `Etwas weniger Umfang tut heute gut.${range}` : r.score >= 32 ? `Heute lieber leicht trainieren.${range}` : 'Heute passt ein Ruhetag am besten.'
}
export const dayCount = (n: number) => plural(n, 'Tag', 'Tage')
export { everyday }
