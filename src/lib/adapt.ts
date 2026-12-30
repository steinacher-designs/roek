import type { Activity, AdaptCfg, BodyEntry, EnduranceTarget, Exercise, PlanEntry, Session, Template, TemplateItem } from './types'
import { exercisePoints, ghosts, inBreak, planState } from './stats'
import { fromMask, recovery, type Rec } from './recovery'
import { fitLoad, type LoadCtx } from './smart'
import { isWork } from './calc'
import { deloading, stalled } from './deload'
import { allOf, choose } from './sources'
import { addDays, dayKey, diffDays, fromKey, hm, kg, num, plural, unitFor } from './format'

/* RØK ADAPT. Feste, nachvollziehbare Regeln auf dem Gerät, keine Vorhersage und keine Diagnose.
   Jeder Wert wird mit den eigenen Werten der letzten sechs Wochen verglichen, nie mit allgemeinen Grenzen. */
export const DEFAULT_ADAPT: AdaptCfg = { at: 0, check: true, suggest: true, sleep: true, endurance: true, recovery: true, garmin: true, strava: false, remind: null }
const BASE_DAYS = 45; const MIN_BASE = 7
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / (l.length || 1)
export const median = (l: number[]) => { const s = [...l].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
/** Übliche Schwankung, unempfindlich gegen einzelne Ausreißer */
export const spread = (l: number[], m: number) => median(l.map(v => Math.abs(v - m))) * 1.4826

/* ---------- Daten eines Kontos je Tag ---------- */
export interface Input { sessions: Session[]; activities: Activity[]; body: BodyEntry[]; maxHr?: number | null; /** Mit RØK Band zählt auch Bewegung im Alltag */ move?: boolean }
export interface DayLoad { strength: number; endurance: number; min: number; /** Herz und Kreislauf beim Krafttraining, nur mit gemessenem Pulsverlauf */ cv: number; /** Alltag */ move: number }
export interface Index { by: Map<string, Map<string, BodyEntry>>; load: Map<string, DayLoad>; first: string | null; input: Input }
/** Nur diese Bereiche gelten als Messwert. Alles andere ist ein Übertragungsfehler. */
const OK: Record<string, [number, number]> = { sleep: [2, 15], 'c:sleep': [2, 15], score: [1, 100], hrv: [5, 300], rhr: [28, 120], stress: [1, 100], bb: [5, 100] }
/** Belastung einer Ausdauereinheit in der Größenordnung eines Arbeitssatzes */
export function cardio(a: Activity, maxHr?: number | null) { const z = a.hrZones; const hard = z?.some(Boolean) ? (z[0] * 0.6 + z[1] * 0.8 + z[2] + z[3] * 1.35 + z[4] * 1.6) / z.reduce((x, y) => x + y, 0) : a.avgHr && maxHr ? clamp(a.avgHr / maxHr / 0.76, 0.6, 1.4) ** 2 : 1; return Math.min(30, ((a.moving ?? a.duration) / 3600) * 9 * hard) }
/** Pulsverlauf in 30-Sekunden-Schritten. Zählt halb, weil die Sätze selbst schon als Belastung zählen. */
export function pulseLoad(hr: number[] | undefined, maxHr?: number | null) { if (!hr?.length || !maxHr) return 0; const w = [0, 0.8, 1, 1.35, 1.6]; return hr.reduce((n, v) => { const z = zoneOfPulse(v, maxHr); return n + (z >= 0 ? w[z] : 0) }, 0) * 0.5 * 9 * 0.5 / 60 }
/** Zone 0 bis 4 ab 50 % des Maximalpulses, -1 darunter oder ohne Messwert */
export const zoneOfPulse = (v: number, maxHr: number) => { const p = v / maxHr; return !v || p < 0.5 ? -1 : p < 0.6 ? 0 : p < 0.7 ? 1 : p < 0.8 ? 2 : p < 0.9 ? 3 : 4 }
/** Nur was über den eigenen üblichen Schritten liegt, höchstens so viel wie sechs Arbeitssätze */
export const everyday = (steps: number, usual: number) => clamp((steps - usual) / 2000, 0, 6)
export function index(input: Input, cfg: AdaptCfg, stravaOk = false): Index {
  const use = { ...input, activities: cfg.endurance ? input.activities.filter(a => !a.maybe && (a.source !== 'strava' || (stravaOk && cfg.strava)) && (a.source !== 'garmin' || cfg.garmin)) : [] }
  const by: Index['by'] = new Map(); for (const b0 of input.body) { let b = b0; if (b.src === 'garmin' && !cfg.garmin) { const all = allOf(b); delete all.garmin; const c = choose(b.key, all); if (!c) continue; b = { ...b, ...c } } const r = OK[b.key]; if (r && (b.value < r[0] || b.value > r[1])) continue; let m = by.get(b.key); if (!m) by.set(b.key, m = new Map()); m.set(b.date, b) }
  const load: Index['load'] = new Map(); const at = (d: string) => { let x = load.get(d); if (!x) load.set(d, x = { strength: 0, endurance: 0, min: 0, cv: 0, move: 0 }); return x }
  for (const s of use.sessions) { if (s.status !== 'done') continue; const n = s.exercises.reduce((a, e) => a + e.sets.filter(x => x.done && isWork(x)).reduce((q, x) => q + (x.type === 'F' || x.rir === 0 ? 1.25 : (x.rir ?? 2) >= 4 ? 0.7 : 1), 0), 0); const x = at(dayKey(s.startedAt)); x.strength += n; x.min += s.duration / 60; x.cv += pulseLoad(s.watch?.hr, input.maxHr) }
  for (const a of use.activities) { const x = at(a.day); x.endurance += cardio(a, input.maxHr); x.min += (a.moving ?? a.duration) / 60 }
  if (input.move) { const m = by.get('steps'); const v = m && [...m.values()].map(b => b.value); if (m && v && v.length >= MIN_BASE) { const c = median(v); for (const [d, b] of m) { const p = everyday(b.value, c); if (p > 0) at(d).move += p } } }
  return { by, load, first: [...load.keys()].sort()[0] ?? null, input: use }
}
export const val = (ix: Index, k: string, d: string) => ix.by.get(k)?.get(d)?.value ?? null
export const history = (ix: Index, k: string, d: string, n = BASE_DAYS) => { const m = ix.by.get(k); const out: number[] = []; if (m) for (let i = 1; i <= n; i++) { const v = m.get(addDays(d, -i))?.value; if (v != null) out.push(v) } return out }
export const total = (ix: Index, d: string) => { const l = ix.load.get(d); return l ? l.strength + l.endurance + l.cv + l.move : 0 }
/** Belastung der letzten drei Tage, ältere zählen weniger */
const recent = (ix: Index, d: string) => total(ix, addDays(d, -1)) + total(ix, addDays(d, -2)) * 0.6 + total(ix, addDays(d, -3)) * 0.35

/* ---------- Trainingsbereitschaft ---------- */
export type FactorId = 'sleep' | 'score' | 'hrv' | 'rhr' | 'stress' | 'bb' | 'load' | 'feel' | 'energy' | 'sore' | 'mot'
export interface Factor { id: FactorId; label: string; s: number; w: number; text: string; own: boolean }
export type Zone = 'high' | 'ready' | 'low' | 'tired'
export interface Ready { day: string; score: number | null; zone: Zone | null; quality: 0 | 1 | 2 | 3; factors: Factor[]; missing: string[]; ignored: string[]; mixed: boolean; pain: boolean; hurt: string[] }
export const ZONE: Record<Zone, string> = { high: 'Gut erholt', ready: 'Wie gewohnt', low: 'Etwas müde', tired: 'Müde' }
export const QUALITY = ['Noch zu wenig Daten', 'Datenlage gering', 'Datenlage mittel', 'Datenlage gut'] as const
export const LABEL: Record<FactorId, string> = { sleep: 'Schlafdauer', score: 'Schlafqualität', hrv: 'HRV', rhr: 'Ruhepuls', stress: 'Stress am Vortag', bb: 'Body Battery', load: 'Belastung der letzten Tage', feel: 'Befinden', energy: 'Energie', sore: 'Muskelkater', mot: 'Motivation' }
const h = (v: number) => `${hm(v * 3600)} h`
export const zoneOf = (n: number): Zone => (n >= 80 ? 'high' : n >= 62 ? 'ready' : n >= 45 ? 'low' : 'tired')
export interface Learned { offset: number; weight: Partial<Record<FactorId, number>>; slow: Record<string, number>; n: number; insights: Insight[] }
export interface Insight { id: string; text: string; n: number; flat?: boolean }

/** Vergleich mit den eigenen Werten. sign: +1, wenn höher besser ist */
function compare(ix: Index, id: FactorId, key: string, day: string, sign: 1 | -1, floor: (m: number) => number, w: number, fmt: (v: number) => string, ignored: string[], at = day): Factor | null {
  const v = val(ix, key, at); if (v == null) return null; const l = history(ix, key, at); if (l.length < MIN_BASE) return null; const m = median(l); const z = (v - m) / Math.max(spread(l, m), floor(m))
  // Ein Wert, der völlig aus der eigenen Reihe fällt, ist wahrscheinlicher ein Messfehler als ein Zustand
  if (Math.abs(z) > 6 && (id === 'hrv' || id === 'rhr')) { ignored.push(`${LABEL[id]} ${fmt(v)}`); return null }
  return { id, label: LABEL[id], s: clamp((sign * z) / 2.2, -1, 1), w, own: false, text: `${fmt(v)}, sonst meist ${fmt(m)}` }
}
const WORDS: Record<string, [string, string, string]> = { feel: ['Nicht gut', 'Normal', 'Gut'], energy: ['Wenig', 'Normal', 'Viel'], mot: ['Wenig', 'Normal', 'Viel'], sore: ['Keiner', 'Etwas', 'Deutlich'], sq: ['Schlecht', 'Geht so', 'Gut'] }
export function readiness(ix: Index, day: string, cfg: AdaptCfg, k?: Learned | null): Ready {
  const f: Factor[] = []; const ignored: string[] = []; const missing: string[] = []; const add = (x: Factor | null) => { if (x) f.push(x) }
  if (cfg.sleep) {
    const own = val(ix, 'c:sleep', day); const gm = val(ix, 'sleep', day); const l = [...history(ix, 'sleep', day), ...(ix.by.get('sleep')?.size ? [] : history(ix, 'c:sleep', day))]
    const v = own ?? gm; if (v != null && l.length >= MIN_BASE) { const m = median(l); f.push({ id: 'sleep', label: LABEL.sleep, s: clamp((v - m) / Math.max(spread(l, m), 0.6) / 2.2, -1, 0.7), w: 1, own: own != null, text: `${h(v)}, sonst meist ${h(m)}` }) }
    const q = compare(ix, 'score', 'score', day, 1, () => 6, 0.5, v => num(v, 0), ignored); const sq = val(ix, 'c:sq', day); if (q) add(q); else if (sq != null) add({ id: 'score', label: LABEL.score, s: (sq - 2) * 0.7, w: 0.7, own: true, text: WORDS.sq[sq - 1] })
    if (v == null && sq == null && ix.by.get('sleep')?.size) missing.push('Schlaf von letzter Nacht')
  }
  if (cfg.recovery) {
    add(compare(ix, 'hrv', 'hrv', day, 1, m => m * 0.07, 1, v => `${Math.round(v)} ms`, ignored)); add(compare(ix, 'rhr', 'rhr', day, -1, () => 1.8, 0.7, v => `${Math.round(v)} bpm`, ignored))
    add(compare(ix, 'stress', 'stress', day, -1, () => 5, 0.35, v => num(v, 0), ignored, addDays(day, -1))); add(compare(ix, 'bb', 'bb', day, 1, () => 8, 0.4, v => num(v, 0), ignored)); if ((ix.by.get('hrv')?.size || ix.by.get('rhr')?.size) && val(ix, 'hrv', day) == null && val(ix, 'rhr', day) == null) missing.push('HRV oder Ruhepuls von heute')
  }
  for (const [id, w] of [['feel', 0.9], ['energy', 0.7], ['mot', 0.2]] as const) { const v = val(ix, `c:${id}`, day); if (v != null) add({ id, label: LABEL[id], s: (v - 2) * 0.75, w, own: true, text: WORDS[id][v - 1] }) }
  const sore = val(ix, 'c:sore', day); if (sore != null) add({ id: 'sore', label: LABEL.sore, s: sore === 1 ? 0.25 : sore === 2 ? -0.25 : -0.8, w: 0.5, own: true, text: WORDS.sore[sore - 1] }); if (!f.some(x => x.own)) missing.unshift('Check-in für heute')
  // Belastung erst einordnen, wenn es genug eigenen Verlauf gibt
  const past = Array.from({ length: 42 }, (_, i) => addDays(day, -i - 1)); const trained = past.filter(d => total(ix, d) > 0).length; const old = ix.first && diffDays(day, ix.first) >= 21
  if (trained >= 8 && old) { const l = past.slice(3).map(d => recent(ix, d)); const m = median(l); const now = recent(ix, day); const z = (now - m) / Math.max(spread(l, m), 5); f.push({ id: 'load', label: LABEL.load, s: clamp(-z / 2.4, -1, 0.5), w: 1, own: false, text: z > 1 ? 'Mehr als sonst üblich' : z < -1 ? 'Weniger als sonst üblich' : 'Im üblichen Rahmen' }) } else missing.push('Mindestens acht Trainings in sechs Wochen')
  if (k) for (const x of f) x.w *= k.weight[x.id] ?? 1
  const body = f.filter(x => x.id !== 'load'); const sum = f.reduce((a, x) => a + x.w, 0); const groups = new Set(f.map(x => (['sleep', 'score'].includes(x.id) ? 'sleep' : ['hrv', 'rhr', 'stress', 'bb'].includes(x.id) ? 'body' : x.id === 'load' ? 'load' : 'own'))).size
  const pain = val(ix, 'c:pain', day) === 1; const hurt = pain ? fromMask(val(ix, 'c:hurt', day)) : []; const out: Ready = { day, score: null, zone: null, quality: 0, factors: f.sort((a, b) => Math.abs(b.s * b.w) - Math.abs(a.s * a.w)), missing, ignored, mixed: false, pain, hurt }
  // Ohne einen Wert von heute und ohne zweite Quelle wäre jede Zahl geraten
  if (!body.length || groups < 2 || sum < 1.4) return out
  // Wenig Training und eine schlechte Nacht widersprechen sich nicht, deshalb bleibt die Belastung hier außen vor
  const big = f.filter(x => x.w >= 0.6 && x.id !== 'load'); out.mixed = big.some(x => x.s >= 0.4) && big.some(x => x.s <= -0.4)
  let s = f.reduce((a, x) => a + x.s * x.w, 0) / sum; const full = clamp(sum / 3.4, 0, 1); s *= 0.65 + 0.35 * full; if (out.mixed) s *= 0.7
  out.score = Math.round(clamp((s >= 0 ? 70 + 30 * s : 70 + 70 * s) + (k?.offset ?? 0), 0, 100)); out.zone = zoneOf(out.score); out.quality = clamp((groups >= 3 && sum >= 2.8 && f.some(x => !x.own && x.id !== 'load') ? 3 : groups >= 3 || sum >= 2.2 ? 2 : 1) - (out.mixed ? 1 : 0), 1, 3) as Ready['quality']; return out
}
/** Ein Satz, der die zwei wichtigsten Gründe nennt */
export function explainReady(r: Ready): string {
  if (r.score == null) return r.missing.length ? `Es fehlt noch: ${r.missing.slice(0, 2).join(', ')}.` : 'Es fehlen noch Vergleichswerte.'
  const bad = r.factors.filter(x => x.s <= -0.3); const good = r.factors.filter(x => x.s >= 0.3); const say = (x: Factor) => ({ sleep: x.s < 0 ? 'weniger Schlaf als sonst' : 'mehr Schlaf als sonst', score: x.s < 0 ? 'schlechter geschlafen' : 'gut geschlafen', hrv: x.s < 0 ? 'HRV unter deinem Schnitt' : 'HRV über deinem Schnitt', rhr: x.s < 0 ? 'Ruhepuls höher als sonst' : 'Ruhepuls niedriger als sonst', stress: x.s < 0 ? 'gestern mehr Stress' : 'gestern wenig Stress', bb: x.s < 0 ? 'Body Battery niedriger als sonst' : 'Body Battery höher als sonst', load: x.s < 0 ? 'zuletzt viel trainiert' : 'zuletzt wenig belastet', feel: x.s < 0 ? 'du fühlst dich nicht gut' : 'du fühlst dich gut', energy: x.s < 0 ? 'du hast wenig Energie' : 'du hast viel Energie', sore: x.s < 0 ? 'Muskelkater' : 'kein Muskelkater', mot: x.s < 0 ? 'wenig Motivation' : 'viel Motivation' })[x.id]
  const cap = (t: string) => t[0].toUpperCase() + t.slice(1)
  if (r.mixed) return `${cap(say(bad[0]))}, aber ${say(good[0])}. Die Werte widersprechen sich, verlass dich auf dein Gefühl.`
  const l = (r.score < 62 ? bad : r.score >= 80 ? good : [...bad, ...good]).slice(0, 2).map(say); return l.length ? `${cap(l.join(' und '))}.` : 'Alles im üblichen Rahmen.'
}

/* ---------- Muskeln ---------- */
export const muscles = (ix: Index, day: string, k?: Learned | null, now = day === dayKey() ? Date.now() : fromKey(day).getTime() + 12 * 36e5): Rec[] => recovery(ix.input.sessions, ix.input.activities, ix.input.body, { now, maxHr: ix.input.maxHr, slow: k?.slow })

/* ---------- Aus eigenen Trainings lernen ---------- */
/** Kraftleistung je Tag, verglichen mit den drei Trainings davor */
export function performance(ix: Index, day = dayKey()): { l: Session[]; perf: Map<string, number[]> } {
  const from = fromKey(addDays(day, -180)).getTime(); const until = fromKey(day).getTime()
  const l = ix.input.sessions.filter(s => s.status === 'done' && s.sport === 'strength' && !s.deload && !s.adapt?.ease).sort((a, b) => a.startedAt - b.startedAt); const ids = new Set(l.filter(s => s.startedAt >= from).flatMap(s => s.exercises.map(e => e.exerciseId))); const perf = new Map<string, number[]>()
  for (const id of ids) { const p = exercisePoints(l, id).filter(x => x.e1rm); p.forEach((x, i) => { if (i < 3 || x.at < from || x.at >= until) return; const prev = p.slice(i - 3, i); if (x.at - prev[2].at > 30 * 864e5) return; const d = dayKey(x.at); perf.set(d, [...(perf.get(d) ?? []), x.e1rm! / mean(prev.map(q => q.e1rm!)) - 1]) }) }
  return { l, perf }
}
/** Verschiebungen bleiben klein, brauchen mehrere Trainings und lassen sich jederzeit nachrechnen. Es sind Zusammenhänge, keine Ursachen. */
export function learn(ix: Index, cfg: AdaptCfg, day = dayKey()): Learned {
  const out: Learned = { offset: 0, weight: {}, slow: {}, n: 0, insights: [] }
  const { l, perf } = performance(ix, day)
  const rows = [...perf].map(([d, v]) => { const s = l.filter(x => dayKey(x.startedAt) === d); const all = s.flatMap(x => x.exercises.flatMap(e => e.sets.filter(isWork))); const done = all.length ? all.filter(x => x.done).length / all.length : 1; const rating = s.find(x => x.rating)?.rating; return { d, p: clamp(mean(v), -0.12, 0.12) * 100 + (rating ? (rating - 3) * 0.5 : 0) - (done < 0.6 ? 2 : 0), r: readiness(ix, d, cfg) } }).filter(x => x.r.factors.length).sort((a, b) => a.d.localeCompare(b.d))
  const scored = rows.filter(x => x.r.score != null).slice(-24); out.n = scored.length
  if (scored.length >= 8) out.offset = Math.round(clamp(mean(scored.map(x => clamp(x.p / 3, -1, 1) - clamp((x.r.score! - 70) / 30, -1, 1))) * 4, -5, 5) * 10) / 10
  for (const id of ['sleep', 'score', 'hrv', 'rhr', 'stress', 'bb', 'load', 'feel', 'energy'] as FactorId[]) {
    const x = rows.flatMap(r => { const f = r.r.factors.find(q => q.id === id); return f ? [{ s: f.s, p: r.p }] : [] }); const low = x.filter(q => q.s <= -0.35).map(q => q.p); const norm = x.filter(q => q.s > -0.2).map(q => q.p); if (low.length < 5 || norm.length < 5) continue
    const diff = mean(norm) - mean(low); out.weight[id] = Math.round(clamp(1 + diff * 0.07, 0.8, 1.25) * 100) / 100
    const when = { sleep: 'Nach weniger Schlaf als üblich', score: 'Nach schlechterem Schlaf', hrv: 'An Tagen mit niedriger HRV', rhr: 'An Tagen mit höherem Ruhepuls', stress: 'Nach Tagen mit viel Stress', bb: 'Bei niedriger Body Battery', load: 'Nach viel Belastung', feel: 'Wenn du dich nicht gut gefühlt hast', energy: 'Mit wenig Energie', sore: '', mot: '' }[id]
    out.insights.push({ id, n: low.length, flat: Math.abs(diff) < 1, text: Math.abs(diff) < 1 ? `${when} war deine Kraftleistung etwa gleich wie sonst.` : `${when} lag deine Kraftleistung im Schnitt ${num(Math.abs(diff), 1)} % ${diff > 0 ? 'unter' : 'über'} den übrigen Trainings.` })
  }
  // Muskelkater mit der Schätzung vergleichen
  const count = new Map<string, number>(); for (const [d, b] of ix.by.get('c:sore') ?? []) { if (d < addDays(day, -120) || d >= day) continue; const areas = fromMask(val(ix, 'c:areas', d)); const est = recovery(ix.input.sessions, ix.input.activities, [], { now: fromKey(d).getTime() + 8 * 36e5, maxHr: ix.input.maxHr }); for (const e of est) { const sore = b.value > 1 && areas.includes(e.muscle); if (sore && e.state === 'fresh') count.set(e.muscle, (count.get(e.muscle) ?? 0) + 1); else if (!sore && b.value === 1 && e.state === 'tired') count.set(e.muscle, (count.get(e.muscle) ?? 0) - 1) } }
  for (const [m, n] of count) if (Math.abs(n) >= 3) out.slow[m] = Math.round(clamp(1 + (n > 0 ? n - 2 : n + 2) * 0.04, 0.85, 1.2) * 100) / 100
  return out
}

/* ---------- Vorschläge ---------- */
export interface Change { name: string; from: string; to: string }
export interface Proposal { kind: 'keep' | 'ease' | 'move' | 'swap'; title: string; short: string; changes: Change[]; why: string[]; used: string[]; items?: TemplateItem[]; endurance?: EnduranceTarget; move?: { id: string; to: string | null }; swap?: { a: string; b: string }; alt?: Proposal; note?: string }
export interface Ctx extends LoadCtx { exercises: Map<string, Exercise>; sessions: Session[]; activities: Activity[]; templates: Template[]; plan: PlanEntry[]; breaks: { id: string; from: string; to: string; reason: string }[] }
const work = (i: TemplateItem) => i.sets.filter(x => x.type !== 'W')
export const lastWeight = (id: string, sessions: Session[]): number | null => { const g = ghosts(sessions, id).find(x => !x.session.deload && !x.session.adapt?.ease); const w = g?.ex.sets.filter(x => x.type === 'A' && x.done && x.weight).map(x => x.weight!); return w?.length ? Math.max(...w) : null }
export interface Tweak { sets?: number; load?: number; rest?: number; drop?: boolean; swap?: string }
/** Eine Übung für heute verändern. Die Vorlage selbst bleibt unberührt, gearbeitet wird auf einer Kopie. */
export function tweak(i: TemplateItem, t: Tweak, c: Ctx): { item: TemplateItem | null; change: Change | null } {
  const e0 = c.exercises.get(i.exerciseId); const name = e0?.de ?? 'Übung'; const n0 = work(i).length; if (t.drop) return { item: null, change: { name, from: plural(n0, 'Satz', 'Sätze'), to: 'Heute auslassen' } }
  const x = structuredClone(i); const parts: [string, string][] = []; const e = t.swap ? c.exercises.get(t.swap) : e0
  if (t.swap && e) { x.exerciseId = e.id; x.sets.forEach(s => { s.weight = null; s.pct = null }); parts.push([name, e.de]) }
  if (t.sets) { let n = t.sets; for (let k = x.sets.length - 1; k >= 0 && n > 0 && work(x).length > 1; k--) if (x.sets[k].type !== 'W') { x.sets.splice(k, 1); n-- } if (work(x).length !== n0) parts.push([plural(n0, 'Satz', 'Sätze'), plural(work(x).length, 'Satz', 'Sätze')]) }
  if (t.load && t.load < 1 && e && !t.swap && e.kind === 'weight') {
    const base = lastWeight(e.id, c.sessions); let done: [number, number] | null = null
    for (const s of x.sets) { if (s.type !== 'A' && s.type !== 'B') continue; if (s.pct && s.weight == null) { const p = Math.round(s.pct * t.load); if (!done) parts.push([`${num(s.pct, 0)} %`, `${p} %`]); done = [s.pct, p]; s.pct = p; continue } const from = s.weight ?? base; if (from == null) continue; const to = fitLoad(e, from * t.load, c, 'down'); if (to > 0 && to < from - 0.01) { s.weight = to; if (!done) { done = [from, to]; parts.push([kg(from, unitFor(e.id)), kg(to, unitFor(e.id))]) } } }
  }
  if (t.rest) { const r = i.rest ?? e?.rest ?? c.settings.rest.A; x.rest = r + t.rest; x.sets.forEach(s => { if (s.rest != null && s.type !== 'W') s.rest += t.rest! }); parts.push([`${num(r, 0)} s Pause`, `${num(r + t.rest, 0)} s`]) }
  return { item: x, change: parts.length ? { name, from: parts.map(p => p[0]).join(', '), to: parts.map(p => p[1]).join(', ') } : null }
}
const main = (t: Template, c: Ctx) => t.items.flatMap(i => c.exercises.get(i.exerciseId)?.primary ?? [])
const target = (e?: EnduranceTarget | null) => (e ? [e.km && `${num(e.km, 1)} km`, e.min && `${num(e.min, 0)} min`, e.intervals && `${e.intervals.reps} Intervalle`, e.intensity].filter(Boolean).join(', ') || 'Ohne feste Vorgabe' : 'Ohne feste Vorgabe')
/** Vorschlag für eine geplante oder gewählte Einheit. Er ändert nichts, erst die Übernahme tut das. */
export function propose(ix: Index, r: Ready, rec: Rec[], c: Ctx, o: { template?: Template | null; entry?: PlanEntry | null }, day = dayKey()): Proposal {
  const t = o.template; const used = [...r.factors.map(f => f.label), ...(rec.length ? ['Deine Trainings der letzten acht Tage'] : [])]; const sport = o.entry?.sport ?? t?.sport ?? 'strength'
  const keep = (short: string, why: string[] = []): Proposal => ({ kind: 'keep', title: 'Wie geplant', short, changes: [], why, used, ...(r.pain ? { note: PAIN } : {}) }); if (!t && !o.entry) return keep('')
  if (deloading(c.settings, day)) return keep('Leichte Woche läuft schon', ['In der leichten Woche sind Gewicht und Sätze bereits reduziert.'])
  const st = new Map(rec.map(x => [x.muscle, x])); const s = r.score; const level = s == null ? 0 : s >= 62 ? 0 : s >= 48 ? 1 : s >= 32 ? 2 : 3; const reasons = r.factors.filter(f => f.s <= -0.3).slice(0, 3).map(f => `${f.label}: ${f.text}`); const strength = sport === 'strength' && !!t?.items.length
  // Ein anderer Tag passt besser, wenn die Hauptmuskeln noch deutlich beansprucht sind
  const tiredShare = (x: Template) => { const m = main(x, c); return m.length ? m.filter(q => st.get(q)?.state === 'tired').length / m.length : 0 }
  const open = c.plan.filter(p => p.date > day && p.date <= addDays(day, 3) && !p.rest && planState(p, day) === 'open').sort((a, b) => a.date.localeCompare(b.date)); const e = o.entry && planState(o.entry, day) === 'open' ? o.entry : null
  const other = e && strength && tiredShare(t!) >= 0.5 ? open.find(p => { const x = c.templates.find(q => q.id === p.templateId); return p.sport === 'strength' ? !!x?.items.length && tiredShare(x) < 0.2 && !main(x, c).some(q => main(t!, c).includes(q)) : level < 2 && !main(t!, c).some(q => ['Quadrizeps', 'Beinbeuger', 'Gesäß', 'Waden'].includes(q)) }) : undefined
  const swap: Proposal | undefined = other && e ? { kind: 'swap', title: 'Tage tauschen', short: `Heute ${other.name}, ${e.name} am ${dayName(other.date)}`, changes: [{ name: 'Heute', from: e.name, to: other.name }, { name: dayName(other.date), from: other.name, to: e.name }], why: [`Noch beansprucht: ${[...new Set(main(t!, c))].filter(q => st.get(q)?.state === 'tired').join(', ')}`], used, swap: { a: e.id, b: other.id } } : undefined
  const free = e ? Array.from({ length: 5 }, (_, i) => addDays(day, i + 1)).find(d => !c.plan.some(p => p.date === d && !p.rest) && !inBreak(c.breaks, d)) ?? null : null
  const move: Proposal | undefined = e ? { kind: 'move', title: 'Heute ausruhen', short: free ? `${e.name} auf ${dayName(free)} verschieben` : `${e.name} heute auslassen`, changes: [{ name: 'Heute', from: e.name, to: 'Ruhetag' }, ...(free ? [{ name: dayName(free), from: 'Frei', to: e.name }] : [])], why: reasons, used, move: { id: e.id, to: free } } : undefined
  let main1: Proposal | null = null
  if (strength) {
    const heavy = /kraft/i.test(c.settings.goal ?? ''); const items: TemplateItem[] = []; const changes: Change[] = []; const local = new Set<string>()
    t!.items.forEach((i, k) => {
      const ex = c.exercises.get(i.exerciseId); if (!ex) { items.push(i); return } const m = st.get(ex.primary); const hurts = r.hurt.some(q => q === ex.primary || ex.secondary.includes(q)); const tw: Tweak = {}; const n = work(i).length
      if (hurts) tw.drop = true
      else {
        if (m?.state === 'tired') { local.add(ex.primary); if (n >= 3) tw.sets = 1 } if (level === 1 && n >= 3 && k > 0) tw.sets = 1
        if (level >= 2) { if (n >= 3) tw.sets = 1; tw.load = heavy ? 0.95 : 0.9; tw.rest = 30 }
      }
      const y = tw.drop || tw.sets || tw.load || tw.rest ? tweak(i, tw, c) : { item: i, change: null }; if (y.item) items.push(y.item); if (y.change) changes.push(y.change)
    })
    if (changes.length && items.length) { const less = t!.items.reduce((a, i) => a + work(i).length, 0) - items.reduce((a, i) => a + work(i).length, 0); const p = [r.hurt.length && t!.items.length !== items.length && `ohne ${r.hurt.join(' und ')}`, less > 0 && `${plural(less, 'Satz', 'Sätze')} weniger`, level >= 2 && `rund ${heavy ? 5 : 10} % weniger Gewicht`].filter(Boolean).join(', '); main1 = { kind: 'ease', title: level >= 2 ? 'Heute leichter' : r.hurt.length ? 'Schmerzende Stellen auslassen' : 'Etwas weniger Umfang', short: p[0].toUpperCase() + p.slice(1), changes, why: [...reasons, ...(local.size ? [`Noch beansprucht: ${[...local].join(', ')}`] : []), ...(r.hurt.length ? [`Schmerzen gemeldet: ${r.hurt.join(', ')}`] : [])], used, items } }
    else if (!items.length) main1 = move ? { ...move, why: [`Schmerzen gemeldet: ${r.hurt.join(', ')}`] } : null
  } else if (sport !== 'strength' && level > 0) {
    const g = o.entry?.endurance ?? t?.endurance; if (g) { const f = level === 1 ? 0.85 : 0.7; const n: EnduranceTarget = { ...g, km: g.km ? Math.round(g.km * f * 10) / 10 : g.km, min: g.min ? Math.round((g.min * f) / 5) * 5 : g.min, ...(level >= 2 ? { intervals: null, pace: null, intensity: 'Locker', min: g.min ? Math.round((g.min * f) / 5) * 5 : g.km ? null : 30 } : {}) }; main1 = { kind: 'ease', title: level >= 2 ? 'Heute locker' : 'Etwas kürzer', short: target(n), changes: [{ name: o.entry?.name ?? t!.name, from: target(g), to: target(n) }], why: reasons, used, endurance: n } }
  }
  const pick = level === 3 && move ? { ...move, alt: main1 ?? swap } : swap && level < 2 ? { ...swap, alt: main1 ?? undefined } : main1 ? { ...main1, alt: level >= 2 ? move : swap } : null
  if (pick) return { ...pick, ...(r.pain ? { note: PAIN } : {}) }
  return keep(s == null ? 'Kein Anlass für eine Änderung' : 'Plan bleibt unverändert', s != null && s >= 80 ? ['Ein hoher Wert ist kein Grund für mehr Gewicht. Steigerungen kommen weiterhin aus deinen letzten Trainings.'] : ['Nichts spricht gegen das geplante Training.'])
}
export const PAIN = 'Muskelkater ist normal, Schmerz nicht. RØK schlägt heute keine Steigerung vor. Bei starken oder anhaltenden Schmerzen lass das bitte ärztlich abklären.'
export const dayName = (d: string) => fromKey(d).toLocaleDateString('de-DE', { weekday: 'long' })
/** Leichte Woche: mehrere Übungen stehen oder die Bereitschaft war die meiste Zeit niedrig, obwohl trainiert wurde */
export function lightWeek(ix: Index, cfg: AdaptCfg, c: Ctx, k?: Learned | null, day = dayKey()): string | null {
  if (deloading(c.settings, day) || (c.settings.deload && diffDays(day, c.settings.deload.to) < 28) || (c.settings.deloadAsked && Date.now() - c.settings.deloadAsked < 14 * 864e5)) return null
  const names = stalled(c.sessions, c.exercises, c.settings); if (names.length) return `${plural(names.length, 'Übung steht', 'Übungen stehen')} seit mehreren Trainings.`
  const l = Array.from({ length: 7 }, (_, i) => readiness(ix, addDays(day, -i), cfg, k).score).filter(x => x != null); const t = Array.from({ length: 7 }, (_, i) => total(ix, addDays(day, -i - 1))).filter(Boolean).length
  return l.length >= 5 && l.filter(x => x < 50).length >= 4 && t >= 3 ? `An ${l.filter(x => x < 50).length} der letzten sieben Tage war deine Bereitschaft niedrig.` : null
}
/** Reihen für die Detailansicht */
export function series(ix: Index, key: 'ready' | string, from: string, to: string, cfg: AdaptCfg, k?: Learned | null) { const n = diffDays(to, from) + 1; const out: { day: string; v: number }[] = []; for (let i = 0; i < n; i++) { const d = addDays(from, i); const v = key === 'ready' ? readiness(ix, d, cfg, k).score : val(ix, key, d) ?? (key === 'sleep' ? val(ix, 'c:sleep', d) : null); if (v != null) out.push({ day: d, v }) } return out }
