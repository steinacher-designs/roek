import type { Activity, BodyEntry, Session, Settings } from './types'
import { epley, isWork, sessionStats } from './calc'
import { addDays, dayKey, diffDays, fromKey, hm, kg, num, pace, plural, toDisp, unitFor, weekStart } from './format'
import { DEFAULT_ADAPT, index, readiness, total } from './adapt'
import { maxHrOf } from './energy'
import { scale } from './vital'
import { bestTime, exercisePoints, records, MOBILITY } from './stats'

/* Rückblicke entstehen ausschließlich aus den eigenen Einträgen. Was fehlt, bekommt keine Seite. */
export type RecapCat = 'name' | 'weight' | 'time' | 'distance' | 'rhythm' | 'records'
export const RECAP_CATS: [RecapCat, string][] = [['name', 'Name'], ['time', 'Trainingszeiten'], ['weight', 'Gewichte'], ['records', 'Rekorde'], ['distance', 'Strecken'], ['rhythm', 'Wochentage und Uhrzeiten']]
export type Slide = { id: string; cat?: RecapCat } & (
  | { kind: 'intro'; lines: string[]; name: string; small: string }
  | { kind: 'count'; title: string; value: number; line: string }
  | { kind: 'time'; title: string; hours: number; line: string }
  | { kind: 'months'; title: string; bars: number[]; best: number; big: string; line: string }
  | { kind: 'list'; title: string; items: [string, string][]; line: string }
  | { kind: 'heavy'; title: string; tons: number; n: number; thing: string; line: string }
  | { kind: 'change'; title: string; name: string; from: number; to: number; unit: string; pct: number; line: string }
  | { kind: 'route'; title: string; km: number; a: string; b: string; line: string; frac: number }
  | { kind: 'rhythm'; title: string; hours: number[]; big: string; line: string }
  | { kind: 'weeks'; title: string; on: boolean[]; from: number; len: number; big: string; line: string }
  | { kind: 'fact'; title: string; big: string; line: string }
  | { kind: 'type'; title: string; name: string; line: string; traits: string[] }
  | { kind: 'versus'; title: string; rows: [string, string, string][] }
  | { kind: 'covers'; title: string; imgs: HTMLCanvasElement[]; line: string }
  | { kind: 'overview'; title: string; rows: [string, string][]; name: string }
  | { kind: 'outro'; lines: string[]; name: string; small: string })
export interface RecapSrc { sessions: Session[]; activities: Activity[]; /** Tageswerte. Verwendet werden nur die vom RØK Band. */ body?: BodyEntry[]; settings: Pick<Settings, 'name' | 'bwVolume' | 'recapSeen'> & Partial<Pick<Settings, 'energy' | 'adapt' | 'ext' | 'maxHr'>> }
export interface RecapInfo { key: string; kind: 'year' | 'month'; year: number; month: number; from: string; to: string; preliminary: boolean; title: string; count: number }
export const MONTHS = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']
const WD = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag']

/* ---------- Verfügbarkeit ---------- */
const lastDay = (y: number, m: number) => dayKey(new Date(y, m + 1, 0))
/** Monate ab dem Ersten des Folgemonats. Das Jahr ab 15. Dezember vorläufig, ab 1. Jänner endgültig. */
export function recaps(s: Pick<RecapSrc, 'sessions' | 'activities'>, now = Date.now()): RecapInfo[] {
  const today = dayKey(now); const days = [...s.sessions.filter(x => x.status === 'done').map(x => dayKey(x.startedAt)), ...s.activities.map(a => a.day)]; const out: RecapInfo[] = []
  const count = (from: string, to: string) => days.filter(d => d >= from && d <= to).length
  for (const ym of new Set(days.map(d => d.slice(0, 7)))) { const [y, m] = ym.split('-').map(Number); const from = `${ym}-01`; const to = lastDay(y, m - 1); if (to < today) out.push({ key: `m${ym}`, kind: 'month', year: y, month: m - 1, from, to, preliminary: false, title: `${MONTHS[m - 1]} ${y}`, count: count(from, to) }) }
  for (const ys of new Set(days.map(d => d.slice(0, 4)))) { const y = +ys; const from = `${y}-01-01`; const to = `${y}-12-31`; if (today >= `${y}-12-15`) out.push({ key: `j${y}`, kind: 'year', year: y, month: 0, from, to, preliminary: today <= to, title: String(y), count: count(from, to) }) }
  return out.sort((a, b) => b.to.localeCompare(a.to) || (a.kind === 'year' ? -1 : 1))
}
export const seenKey = (r: RecapInfo) => r.key + (r.preliminary ? 'p' : '')
export function freshRecap(s: RecapSrc, now = Date.now()): { key: string; hint: string } | null {
  const today = dayKey(now); const seen = s.settings.recapSeen ?? {}
  const l = recaps(s, now).filter(r => r.count >= 3 && !seen[seenKey(r)] && (r.preliminary || diffDays(today, r.to) <= (r.kind === 'year' ? 45 : 21)))
  // Der alte vorläufige Stand zählt nicht als gesehen, sobald das Jahr abgeschlossen ist
  const r = l.find(x => x.kind === 'year') ?? l[0]; return r ? { key: r.key, hint: r.kind === 'year' ? `Dein Jahr ${r.year} ist da${r.preliminary ? ', vorläufig' : ''}` : `Dein Rückblick auf den ${MONTHS[r.month]} ist da` } : null
}

/* ---------- Vergleiche mit nachvollziehbarer Grundlage ---------- */
const THINGS: [number, string, string][] = [[480, 'Konzertflügel', 'je 480 kg'], [1400, 'Kompaktwagen', 'je 1,4 t'], [6000, 'Elefantenbullen', 'je 6 t'], [86000, 'Taurus-Lokomotiven', 'je 86 t'], [277000, 'leere Airbus A380', 'je 277 t'], [7300000, 'Eiffeltürme', 'je 7.300 t Eisen']]
const CITY: [string, number, number][] = [['St. Pölten', 48.2, 15.62], ['Graz', 47.07, 15.44], ['Linz', 48.31, 14.29], ['Salzburg', 47.8, 13.04], ['Innsbruck', 47.27, 11.39], ['Bregenz', 47.5, 9.75], ['Berlin', 52.52, 13.4], ['Rom', 41.9, 12.5], ['Kopenhagen', 55.68, 12.57], ['Paris', 48.86, 2.35], ['Oslo', 59.91, 10.75], ['Tromsø', 69.65, 18.96], ['Reykjavík', 64.15, -21.94], ['New York', 40.71, -74.01]]
const VIE = [48.21, 16.37]; const air = (la: number, lo: number) => { const r = Math.PI / 180; const h = Math.sin(((la - VIE[0]) * r) / 2) ** 2 + Math.cos(VIE[0] * r) * Math.cos(la * r) * Math.sin(((lo - VIE[1]) * r) / 2) ** 2; return 12742 * Math.asin(Math.sqrt(h)) }
export function routeFor(km: number): { a: string; b: string; d: number } | null { const l = CITY.map(([b, la, lo]) => ({ a: 'Wien', b, d: air(la, lo) })).filter(x => x.d <= km); return l.length ? l.sort((x, y) => y.d - x.d)[0] : null }
export function thingFor(kgs: number): { n: number; name: string; each: string } | null { const l = THINGS.filter(t => kgs / t[0] >= 2 && kgs / t[0] < 1000); const t = l.filter(x => kgs / x[0] <= 40).pop() ?? l.pop(); return t ? { n: Math.floor(kgs / t[0]), name: t[1], each: t[2] } : null }
const hourText = (h: number) => `${h} Uhr`

/* ---------- Aufbau ---------- */
export function buildRecap(r: RecapInfo, src: RecapSrc, o: { share?: boolean; hide?: string[] } = {}): Slide[] {
  const hide = new Set(o.hide ?? []); const inR = (d: string) => d >= r.from && d <= r.to; const bw = src.settings.bwVolume
  // Strava erlaubt keine Weitergabe an andere. Zum Teilen wird ohne diese Einheiten neu gerechnet.
  const acts0 = o.share ? src.activities.filter(a => a.source !== 'strava') : src.activities; const ses0 = src.sessions.filter(s => s.status === 'done')
  const S = ses0.filter(s => inR(dayKey(s.startedAt))); const A = acts0.filter(a => inR(a.day)); const E = A.filter(a => a.kind !== MOBILITY); const total = S.length + A.length; if (!total) return []
  const name = hide.has('name') ? '' : src.settings.name.trim().split(/\s+/)[0] ?? ''; const time = [...S, ...A].reduce((n, x) => n + x.duration, 0); const vol = S.reduce((n, s) => n + sessionStats(s, bw).workVolume, 0); const dist = E.reduce((n, a) => n + (a.distance ?? 0), 0) / 1000; const run = E.filter(a => a.sport === 'run'); const ride = E.filter(a => a.sport === 'ride'); const sumKm = (l: Activity[]) => l.reduce((n, a) => n + (a.distance ?? 0), 0) / 1000
  const prs = records(ses0).filter(p => inR(dayKey(p.at))); const starts = [...S, ...A].map(x => new Date(x.startedAt)); const up = E.reduce((n, a) => n + (a.elevation ?? 0), 0)
  const used = new Map<string, { n: number; sets: number }>(); S.forEach(s => s.exercises.forEach(e => { const k = e.sets.filter(x => x.done && isWork(x)).length; if (k) { const u = used.get(e.name) ?? { n: 0, sets: 0 }; used.set(e.name, { n: u.n + 1, sets: u.sets + k }) } })); const top = [...used].sort((a, b) => b[1].n - a[1].n || b[1].sets - a[1].sets)
  // Werte vom Armband sind Gesundheitsdaten und kommen nie in ein Bild zum Teilen
  const daily = o.share ? null : everyday(src.body ?? [], r); const effort = o.share ? null : body2(src, S, A, r)
  const change = strongest(S, r); const out: Slide[] = []; const add = (s: Slide | null | false | undefined) => { if (s && !(s.cat && hide.has(s.cat))) out.push(s) }
  const split = [S.length ? plural(S.length, 'Krafttraining', 'Krafttrainings') : null, run.length ? plural(run.length, 'Lauf', 'Läufe') : null, ride.length ? plural(ride.length, 'Radfahrt', 'Radfahrten') : null, A.length - run.length - ride.length ? `${A.length - run.length - ride.length} weitere` : null].filter(Boolean).join(', ')
  const rec = (p: (typeof prs)[0]) => (p.kind === 'weight' ? kg(p.value, unitFor(p.exerciseId)) : `${p.value} Wdh.`)
  const lastPr = new Map(prs.map(p => [p.exerciseId, p])); const bestPr = [...lastPr.values()].sort((a, b) => b.value / Math.max(1, b.prev) - a.value / Math.max(1, a.prev))

  if (r.kind === 'month') {
    const pf = dayKey(new Date(r.year, r.month - 1, 1)); const pt = lastDay(r.year, r.month - 1); const P = [...ses0.filter(s => { const d = dayKey(s.startedAt); return d >= pf && d <= pt }).map(s => ({ s, a: null as Activity | null })), ...acts0.filter(a => a.day >= pf && a.day <= pt).map(a => ({ s: null as Session | null, a }))]
    add({ id: 'intro', kind: 'intro', lines: [MONTHS[r.month]], name, small: String(r.year) })
    add({ id: 'time', cat: 'time', kind: 'time', title: 'Deine Trainingszeit.', hours: time / 3600, line: `${plural(total, 'Einheit', 'Einheiten')}: ${split}` })
    if (change) add({ id: 'stronger', cat: 'weight', kind: 'change', title: 'Stärker als am Monatsanfang.', ...change })
    else if (dist > 0) { const l = [...E].filter(a => a.distance).sort((a, b) => b.distance! - a.distance!)[0]; add({ id: 'longest', cat: 'distance', kind: 'fact', title: 'Deine weiteste Strecke.', big: `${num(l.distance! / 1000, 1)} km`, line: `${l.name} am ${fromKey(l.day).getDate()}. ${MONTHS[r.month]}` }) }
    if (prs.length) add({ id: 'records', cat: 'records', kind: 'list', title: prs.length === 1 ? 'Ein neuer Rekord.' : `${prs.length} neue Rekorde.`, items: bestPr.slice(0, 5).map(p => [p.name, rec(p)] as [string, string]), line: '' }); else if (top[0] && top[0][1].n > 2) add({ id: 'top', kind: 'fact', title: 'Am häufigsten dabei.', big: top[0][0], line: `${top[0][1].n} Mal trainiert, ${top[0][1].sets} Arbeitssätze` })
    if (P.length >= 2) { const pT = P.reduce((n, x) => n + (x.s ?? x.a)!.duration, 0); const pV = P.reduce((n, x) => n + (x.s ? sessionStats(x.s, bw).workVolume : 0), 0); const pD = P.reduce((n, x) => n + (x.a?.distance ?? 0), 0) / 1000; const rows: [string, string, string][] = [['Einheiten', num(P.length, 0), num(total, 0)]]; if (!hide.has('time')) rows.push(['Stunden', hm(pT), hm(time)]); if (pV && vol && !hide.has('weight')) rows.push(['Tonnen bewegt', num(pV / 1000, 1), num(vol / 1000, 1)]); if (pD && dist && !hide.has('distance')) rows.push(['Kilometer', num(pD, 0), num(dist, 0)]); add({ id: 'versus', kind: 'versus', title: `${MONTHS[(r.month + 11) % 12]} und ${MONTHS[r.month]}.`, rows }) }
    add(daily); add(effort)
    add({ id: 'overview', kind: 'overview', title: `${MONTHS[r.month]} ${r.year}`, name, rows: ([['Einheiten', num(total, 0)], !hide.has('time') && ['Stunden', hm(time)], vol && !hide.has('weight') && ['Tonnen', num(vol / 1000, 1)], dist && !hide.has('distance') && ['Kilometer', num(dist, 0)], prs.length && !hide.has('records') && ['Rekorde', num(prs.length, 0)]] as ([string, string] | false | 0)[]).filter((x): x is [string, string] => !!x) })
    return out.length > 6 ? out.filter(s => s.id !== 'time' || out.length <= 6) : out
  }

  const mon = Array.from({ length: 12 }, (_, i) => [...S, ...A].filter(x => new Date(x.startedAt).getMonth() === i)); const bars = mon.map(l => l.reduce((n, x) => n + x.duration, 0) / 3600); const best = bars.indexOf(Math.max(...bars))
  add({ id: 'intro', kind: 'intro', lines: ['YOUR', 'YEAR IN', 'MOTION.'], name, small: `${r.year}${r.preliminary ? ', vorläufig' : ''}` })
  add({ id: 'count', kind: 'count', title: 'Du warst da.', value: total, line: split })
  add({ id: 'time', cat: 'time', kind: 'time', title: 'Deine Trainingszeit.', hours: time / 3600, line: time > 86400 ? `Das sind ${num(time / 86400, 1)} ganze Tage. Jeder Ring ist einer davon.` : `Im Schnitt ${num(time / total / 60, 0)} Minuten pro Einheit.` })
  if (bars.filter(Boolean).length > 1) add({ id: 'month', cat: 'time', kind: 'months', title: 'Dein stärkster Monat.', bars, best, big: MONTHS[best], line: `${hm(bars[best] * 3600)} Stunden in ${plural(mon[best].length, 'Einheit', 'Einheiten')}` })
  if (top.length >= 3) add({ id: 'top', kind: 'list', title: 'Deine Lieblingsübung.', items: top.slice(0, 5).map(([n, u]) => [n, `${u.n} ×`] as [string, string]), line: `${plural(used.size, 'verschiedene Übung', 'verschiedene Übungen')} insgesamt` })
  const th = thingFor(vol); if (vol > 1000 && th) add({ id: 'heavy', cat: 'weight', kind: 'heavy', title: 'Heavy things.', tons: vol / 1000, n: th.n, thing: th.name, line: `So viel wie ${num(th.n, 0)} ${th.name}, ${th.each}. Gerechnet ohne Aufwärmsätze.` })
  if (change) add({ id: 'stronger', cat: 'weight', kind: 'change', title: 'Du bist stärker geworden.', ...change }); else { const f = faster(run); if (f) add({ id: 'faster', cat: 'time', kind: 'fact', title: 'Du bist schneller geworden.', ...f }) }
  if (prs.length) add({ id: 'records', cat: 'records', kind: 'list', title: 'Deine Rekorde.', items: [[plural(prs.length, 'Rekord', 'Rekorde'), ''], ...bestPr.slice(0, 5).map(p => [p.name, rec(p)] as [string, string])], line: bestPr.length > 5 ? `und bei ${bestPr.length - 5} weiteren Übungen` : '' })
  if (dist >= 5) { const c = routeFor(dist); const parts = [run.length && ride.length ? `${num(sumKm(run), 0)} km gelaufen, ${num(sumKm(ride), 0)} km gefahren` : null, up > 100 ? `${num(up, 0)} Höhenmeter` : null].filter(Boolean).join(', '); add({ id: 'route', cat: 'distance', kind: 'route', title: 'Going places.', km: dist, a: c?.a ?? '', b: c?.b ?? '', frac: c ? Math.min(1, c.d / dist) : 1, line: [c ? `Weiter als von ${c.a} nach ${c.b}, Luftlinie ${num(c.d, 0)} km.` : null, parts ? `${parts}.` : null].filter(Boolean).join(' ') }) }
  const b5 = bestTime(run, 5000); if (!S.length && b5) add({ id: 'fast', cat: 'time', kind: 'fact', title: 'Deine schnellsten 5 km.', big: `${Math.floor(b5.sec / 60)}:${String(Math.round(b5.sec % 60)).padStart(2, '0')}`, line: pace(b5.sec / 5) })
  if (total >= 8) { const wd = WD.map((_, i) => starts.filter(x => (x.getDay() + 6) % 7 === i).length); const hr = Array.from({ length: 24 }, (_, h) => starts.filter(x => x.getHours() === h).length); const d = wd.indexOf(Math.max(...wd)); const h = hr.indexOf(Math.max(...hr)); add({ id: 'rhythm', cat: 'rhythm', kind: 'rhythm', title: 'Dein Rhythmus.', hours: hr, big: WD[d], line: `${plural(wd[d], 'Einheit', 'Einheiten')} an diesem Tag. Am liebsten startest du gegen ${hourText(h)}.` }) }
  const wk = weeks(r, [...S.map(s => dayKey(s.startedAt)), ...A.map(a => a.day)]); if (wk.len >= 3) add({ id: 'weeks', kind: 'weeks', title: 'Consistency.', on: wk.on, from: wk.from, len: wk.len, big: `${wk.len} Wochen`, line: `am Stück aktiv. Insgesamt in ${wk.on.filter(Boolean).length} Wochen dieses Jahres.` })
  add(daily); add(effort)
  add(fact(S, E, starts, hide))
  const ty = typeOf(S, E, starts, wk); if (ty && total >= 10) add({ id: 'type', kind: 'type', title: 'Dein Trainingstyp.', ...ty })
  add({ id: 'overview', kind: 'overview', title: String(r.year), name, rows: ([['Einheiten', num(total, 0)], !hide.has('time') && ['Stunden', num(time / 3600, 0)], vol && !hide.has('weight') && ['Tonnen bewegt', num(vol / 1000, 0)], dist >= 1 && !hide.has('distance') && ['Kilometer', num(dist, 0)], prs.length && !hide.has('records') && ['Rekorde', num(prs.length, 0)], wk.len >= 2 && ['Wochen am Stück', num(wk.len, 0)], top[0] && ['Häufigste Übung', top[0][0]]] as ([string, string] | false | 0 | undefined)[]).filter((x): x is [string, string] => !!x) })
  add({ id: 'outro', kind: 'outro', lines: ['SEE YOU', 'NEXT', 'YEAR.'], name, small: r.preliminary ? 'Bis 31. Dezember wächst dieser Rückblick noch mit.' : String(r.year) })
  return out
}
/** Belastung, Erholung und Verbrauch. Nur mit eingeschalteten Erweiterungen, nie zum Teilen. */
export function body2(src: RecapSrc, S: Session[], A: Activity[], r: Pick<RecapInfo, 'from' | 'to'>): Slide | null {
  const items: [string, string][] = []; const st = src.settings
  if (st.ext?.band && src.body?.length) {
    const cfg = st.adapt ?? DEFAULT_ADAPT; const ix = index({ sessions: src.sessions, activities: src.activities, body: src.body, maxHr: maxHrOf({ maxHr: st.maxHr ?? null, energy: st.energy }), move: true }, cfg); const days = Array.from({ length: diffDays(r.to, r.from) + 1 }, (_, i) => addDays(r.from, i)).filter(k => k <= dayKey()); const v = days.map(k => readiness(ix, k, cfg).score).filter((x): x is number => x != null); const l = days.map(k => scale(total(ix, k))).filter(x => x > 0)
    if (v.length >= 7) items.push(['Erholung', num(v.reduce((a, b) => a + b, 0) / v.length, 0)]); if (l.length >= 5) items.push(['Belastung an aktiven Tagen', num(l.reduce((a, b) => a + b, 0) / l.length, 1)])
  }
  const kcal = st.energy?.on ? S.reduce((n, s) => n + (s.energy?.kcal ?? 0), 0) + A.reduce((n, a) => n + (a.kcal ?? 0), 0) : 0; if (kcal >= 500) items.push(['Kalorien im Training', `rund ${num(Math.round(kcal / 100) * 100, 0)}`])
  return items.length ? { id: 'body', kind: 'list', title: 'Dein Aufwand.', items, line: 'Im Schnitt je Tag, Kalorien insgesamt und geschätzt' } : null
}
/** Durchschnitt der Tage mit Messwerten vom RØK Band, mit Vergleich zum Zeitraum davor. Unter sieben Tagen gibt es keine Seite. */
export function everyday(body: BodyEntry[], r: Pick<RecapInfo, 'from' | 'to'>): Slide | null {
  const mine = body.filter(b => b.src === 'band' || b.all?.band != null); const n = diffDays(r.to, r.from) + 1; const at = (k: string, a: string, z: string) => mine.filter(b => b.key === k && b.date >= a && b.date <= z)
  const avg = (k: string, a: string, z: string) => { const v = at(k, a, z); return v.length >= 7 ? v.reduce((q, b) => q + b.value, 0) / v.length : null }; const F: [string, string, number, (v: number) => string, (v: number) => string][] = [['steps', 'Schritte', 300, v => num(v, 0), v => num(v, 0)], ['sleep', 'Schlaf', 0.17, v => `${hm(v * 3600)} h`, v => `${num(v * 60, 0)} min`], ['rhr', 'Ruhepuls', 1, v => `${num(v, 0)} bpm`, v => num(v, 0)], ['amin', 'Aktive Minuten', 5, v => num(v, 0), v => num(v, 0)]]
  const items = F.flatMap(([k, l, min, f, g]): [string, string][] => { const v = avg(k, r.from, r.to); if (v == null) return []; const p = avg(k, addDays(r.from, -n), addDays(r.from, -1)); const d = p == null ? 0 : v - p; return [[l, `${f(v)}${Math.abs(d) >= min ? `, ${g(Math.abs(d))} ${d > 0 ? 'mehr' : 'weniger'}` : ''}`]] })
  return items.length ? { id: 'daily', kind: 'list', title: 'Abseits vom Training.', items, line: `Im Schnitt, aus ${new Set(mine.filter(b => b.date >= r.from && b.date <= r.to).map(b => b.date)).size} Tagen mit dem Armband${items.some(x => /mehr|weniger/.test(x[1])) ? ', verglichen mit dem Zeitraum davor' : ''}` } : null
}
function strongest(S: Session[], r: RecapInfo): { name: string; from: number; to: number; unit: string; pct: number; line: string } | null {
  const ids = new Map<string, string>(); S.forEach(s => s.exercises.forEach(e => { if (e.kind === 'weight') ids.set(e.exerciseId, e.name) })); let b: ReturnType<typeof strongest> = null; const min = r.kind === 'year' ? 5 : 3
  for (const [id, name] of ids) { const p = exercisePoints(S, id).filter(x => x.max); if (p.length < min) continue; const from = p[0].max!; const hi = p.reduce((a, x) => (x.max! > a.max! ? x : a)); const to = hi.max!; if (from < 10 || to <= from) continue; const pct = ((to - from) / from) * 100; if (!b || pct > b.pct) b = { name, from: toDisp(from, unitFor(id)), to: toDisp(to, unitFor(id)), unit: unitFor(id), pct, line: `Von ${kg(from, unitFor(id))} auf ${kg(to, unitFor(id))} in ${plural(Math.max(1, Math.round((hi.at - p[0].at) / 6048e5)), 'Woche', 'Wochen')}` } }
  return b
}
function faster(run: Activity[]): { big: string; line: string } | null { const l = run.filter(a => a.distance && a.distance > 2500).sort((a, b) => a.startedAt - b.startedAt); if (l.length < 8) return null; const p = (x: Activity[]) => x.reduce((n, a) => n + (a.moving ?? a.duration), 0) / (x.reduce((n, a) => n + a.distance!, 0) / 1000); const a = p(l.slice(0, 4)); const b = p(l.slice(-4)); return a - b > 4 ? { big: `${Math.round(a - b)} s`, line: `pro Kilometer. Deine ersten vier Läufe lagen bei ${pace(a)}, die letzten vier bei ${pace(b)}.` } : null }
function weeks(r: RecapInfo, days: string[]) { const set = new Set(days.map(weekStart)); const on: boolean[] = []; for (let k = weekStart(r.from); k <= r.to; k = addDays(k, 7)) on.push(set.has(k)); let len = 0; let from = 0; let c = 0; on.forEach((x, i) => { c = x ? c + 1 : 0; if (c > len) { len = c; from = i - c + 1 } }); return { on, len, from } }
/** Eine Beobachtung, die man nicht erwartet. Gewählt wird die auffälligste. */
function fact(S: Session[], E: Activity[], starts: Date[], hide: Set<string>): Slide | null {
  const c: { s: number; cat?: RecapCat; big: string; line: string }[] = []; const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length
  const reps = S.reduce((n, s) => n + sessionStats(s).reps, 0); if (reps > 1000) c.push({ s: 0.4 + Math.min(0.3, reps / 60000), big: num(reps, 0), line: 'Wiederholungen in deinem Trainingsbuch.' })
  const rest = S.reduce((n, s) => n + s.exercises.reduce((m, e) => m + e.sets.reduce((k, x) => k + (x.restActual ?? 0), 0), 0), 0); const dur = S.reduce((n, s) => n + s.duration, 0); if (rest > 7200 && dur) c.push({ s: 0.75, cat: 'time', big: `${num(rest / 3600, 0)} Stunden`, line: `hast du zwischen den Sätzen gewartet. Das waren ${num((rest / dur) * 100, 0)} Prozent deiner Zeit im Krafttraining.` })
  const by = WD.map((_, i) => S.filter(s => (new Date(s.startedAt).getDay() + 6) % 7 === i && s.duration)); const av = by.map(l => (l.length >= 4 ? mean(l.map(s => s.duration)) : null)); const ok = av.map((v, i) => ({ v, i })).filter((x): x is { v: number; i: number } => x.v != null).sort((a, b) => b.v - a.v); if (ok.length >= 2) { const df = (ok[0].v - ok[ok.length - 1].v) / 60; if (df >= 6) c.push({ s: 0.5 + Math.min(0.4, df / 60), cat: 'rhythm', big: `${Math.round(df)} Minuten`, line: `länger als am ${WD[ok[ok.length - 1].i]} trainierst du im Schnitt am ${WD[ok[0].i]}.` }) }
  const early = [...starts].sort((a, b) => (a.getHours() * 60 + a.getMinutes()) - (b.getHours() * 60 + b.getMinutes()))[0]; if (early && early.getHours() < 6 && early.getHours() > 2) c.push({ s: 0.9, cat: 'rhythm', big: early.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }), line: `So früh hast du am ${early.getDate()}. ${MONTHS[early.getMonth()]} angefangen.` })
  const both = new Set(S.map(s => dayKey(s.startedAt))); const dbl = new Set(E.filter(a => both.has(a.day)).map(a => a.day)).size; if (dbl >= 5) c.push({ s: 0.62, big: `${dbl} Tage`, line: 'mit Krafttraining und Ausdauer am selben Tag.' })
  let heavy: { v: number; n: string; u: ReturnType<typeof unitFor> } | null = null; S.forEach(s => s.exercises.forEach(e => { if (e.kind === 'weight') e.sets.forEach(x => { if (x.done && isWork(x) && x.weight && x.reps) { const v = epley(x.weight, x.reps); if (!heavy || v > heavy.v) heavy = { v, n: e.name, u: unitFor(e.exerciseId) } } }) })); if (heavy) { const h = heavy as { v: number; n: string; u: ReturnType<typeof unitFor> }; if (h.v > 60) c.push({ s: 0.35, cat: 'weight', big: `${num(toDisp(h.v, h.u), 0)} ${h.u}`, line: `könntest du bei ${h.n} rechnerisch einmal bewegen. Geschätzt aus deinem besten Satz.` }) }
  const b = c.filter(x => !x.cat || !hide.has(x.cat)).sort((x, y) => y.s - x.s)[0]; return b ? { id: 'fact', cat: b.cat, kind: 'fact', title: 'Eine Zahl am Rande.', big: b.big, line: b.line } : null
}
const TYPES: Record<string, string> = { 'THE EARLY BIRD': 'Die meisten Einheiten beginnst du vor 9 Uhr.', 'THE NIGHT OWL': 'Du trainierst am liebsten am Abend.', 'THE HYBRID': 'Kraft und Ausdauer im Gleichgewicht.', 'THE CONSISTENT': 'Woche für Woche da, ohne große Lücken.', 'THE POWERHOUSE': 'Dein Schwerpunkt ist Krafttraining.', 'THE EXPLORER': 'Dein Schwerpunkt ist Ausdauer.', 'THE WEEKEND WARRIOR': 'Du trainierst vor allem am Wochenende.' }
function typeOf(S: Session[], E: Activity[], starts: Date[], wk: { on: boolean[] }): { name: string; line: string; traits: string[] } | null {
  const n = starts.length; if (!n) return null; const q = (f: (d: Date) => boolean) => starts.filter(f).length / n; const early = q(d => d.getHours() < 9); const night = q(d => d.getHours() >= 20); const end = q(d => d.getDay() % 6 === 0); const st = S.length / Math.max(1, S.length + E.length); const first = wk.on.indexOf(true); const live = wk.on.slice(first); const last = live.lastIndexOf(true) + 1; const steady = last >= 8 ? live.slice(0, last).filter(Boolean).length / last : 0
  // Wie weit liegt jeder Wert über der Schwelle, ab der er typisch ist
  const c: [string, number][] = [['THE EARLY BIRD', (early - 0.5) / 0.5], ['THE NIGHT OWL', (night - 0.4) / 0.6], ['THE WEEKEND WARRIOR', (end - 0.5) / 0.5], ['THE HYBRID', S.length >= 5 && E.length >= 5 ? 0.62 - Math.abs(st - 0.5) * 1.6 : -1], ['THE CONSISTENT', (steady - 0.86) / 0.3], ['THE POWERHOUSE', (st - 0.75) / 0.5], ['THE EXPLORER', (0.25 - st) / 0.5]]
  const [name, v] = c.sort((a, b) => b[1] - a[1])[0]; const nm = v >= 0 ? name : st >= 0.5 ? 'THE POWERHOUSE' : 'THE EXPLORER'
  return { name: nm, line: TYPES[nm], traits: [`${num(st * 100, 0)} % Kraft`, steady ? `${num(steady * 100, 0)} % der Wochen aktiv` : '', `${num(early * 100, 0)} % vor 9 Uhr`].filter(Boolean) }
}
export const slideText = (s: Slide): string => { switch (s.kind) { case 'intro': case 'outro': return [s.lines.join(' ').replace(/\.$/, ''), s.name, s.small].filter(Boolean).join('. '); case 'count': return `${s.title} ${s.value} Einheiten. ${s.line}`; case 'time': return `${s.title} ${num(s.hours, 0)} Stunden. ${s.line}`; case 'heavy': return `${s.title} ${num(s.tons, 1)} Tonnen. ${s.line}`; case 'change': return `${s.title} ${s.name}, plus ${num(s.pct, 0)} Prozent. ${s.line}`; case 'route': return `${s.title} ${num(s.km, 0)} Kilometer. ${s.line}`; case 'list': return `${s.title} ${s.items.map(i => i.join(' ')).join(', ')}. ${s.line}`; case 'versus': return `${s.title} ${s.rows.map(r => `${r[0]}: ${r[1]}, jetzt ${r[2]}`).join('. ')}`; case 'overview': return `${s.title}. ${s.rows.map(r => r.join(' ')).join(', ')}`; case 'covers': return `${s.title}. ${s.line}`; case 'type': return `${s.title} ${s.name}. ${s.line}`; default: return `${s.title} ${s.big}. ${s.line}` } }
