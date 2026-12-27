import type { Row } from '../lib/types'

/* RØK STUDIO. Datenformen und reine Funktionen, ohne Oberfläche und ohne Netz. */
export type Goal = 'Kraft' | 'Muskelaufbau' | 'Einstieg' | 'Ausdauer' | 'Beweglichkeit'
export type Place = 'Studio' | 'Zuhause' | 'Überall'
export interface PSet { ex: string; sets: number; lo: number; hi: number; rest: number; /** Zeit statt Wiederholungen */ sec?: number; alt?: string[]; ss?: string | null; note?: string; /** Angaben zu eigenen Übungen, damit andere sie anlegen können */ def?: { de: string; en: string; kind: string; unilateral: boolean; primary: string; secondary: string[]; equipment: string } }
export interface PDay { id: string; name: string; focus: string; /** Tag im Wochenmuster, 0 ist der erste Trainingstag */ at: number; warm?: string | null; cool?: string | null; items: PSet[]; /** Beweglichkeit: Übung und Menge */ steps?: [string, number][] }
export interface Phase { to: number; name: string; text: string; /** Änderung der Sätze je Übung */ sets?: number; /** Wiederholungen der ersten Übung jedes Tages */ main?: [number, number] }
export interface Doc { name: string; desc: string; about?: string; goal: Goal; level: 1 | 2 | 3; place: Place; weeks: number; days: PDay[]; phases: Phase[]; color: string }
/** Herkunft bleibt bei gespeicherten Programmen und Remixes erhalten */
export interface Origin { id: string; v: number; name: string; by: string; byId?: string | null }
export interface Program extends Row { kind: 'own' | 'remix' | 'saved'; doc: Doc; origin?: Origin | null; created: number; /** Editierbares Cover */ cover?: string | null; /** Fertiges Bild eines gespeicherten Programms */ pic?: string | null; pub?: { id: string; v: number; vis: 'public' | 'private' } | null; changed?: number; archived?: boolean }
export interface Run extends Row { ref: string; name: string; doc: Doc; at: number; tpl: Record<string, string>; status: 'on' | 'done' | 'stop'; end?: number | null; planned: boolean; phase?: number; cover?: string | null; pic?: string | null; origin?: Origin | null; rated?: boolean }
export type ItemKind = 'program' | 'template' | 'exercise' | 'routine' | 'recipe'
export interface CItem { id: string; k: ItemKind; ref: string; name: string; sub?: string; by?: string; at: number }
export interface Collection extends Row { name: string; desc: string; items: CItem[]; cover?: string | null; created: number; /** Kennung auf dem Server, wenn gemeinsam oder öffentlich */ shared?: string | null; opened?: number }
export interface CoverRow extends Row { doc: Cover; created: number; name?: string; /** Selbst gestaltet, nicht nur übernommen */ own?: boolean }

export type Font = 'anton' | 'serif' | 'serif-i' | 'wide' | 'shoulders' | 'sans' | 'mono'
export interface Layer { id: string; k: 'text' | 'box' | 'line' | 'ring'; x: number; y: number; /** Breite, bei Text nur für Umbruch */ w: number; h?: number; text?: string; font?: Font; size?: number; /** Laufweite in Anteilen der Größe */ ls?: number; lh?: number; align?: 'left' | 'center' | 'right'; color: string; rot?: number; upper?: boolean; a?: number; blend?: 'normal' | 'overlay' | 'difference' | 'multiply'; outline?: boolean; metal?: boolean; /** Größe so wählen, dass die längste Zeile die Breite füllt */ fit?: boolean }
export interface Pic { /** Mitgeliefertes Foto oder eigene Aufnahme als Data-URL */ src: string; x: number; y: number; zoom: number; bright: number; contrast: number; bw: boolean; blur: number }
export interface Cover { v: 1; bg: string; pic?: Pic | null; tint?: { c: string; a: number; mode: 'color' | 'multiply' | 'screen' | 'normal' } | null; shade?: number; flash?: boolean; grain: number; layers: Layer[] }
export interface StudioCfg { at: number; community: boolean; profile: boolean; activity: 'off' | 'mutual' | 'followers'; mix: boolean; notify: boolean; wrapped: boolean; view: 'grid' | 'list'; hist: string[]; seenDrop?: string | null; news?: boolean }
export const DEF: StudioCfg = { at: 0, community: false, profile: false, activity: 'off', mix: false, notify: false, wrapped: true, view: 'grid', hist: [] }
export const cfgOf = (c?: Partial<StudioCfg> | null): StudioCfg => ({ ...DEF, ...c })
export const LEVEL = ['', 'Einstieg', 'Mittel', 'Fortgeschritten'] as const

/* ---------- Ableitungen ---------- */
export interface ExInfo { primary: string; secondary: string[]; equipment: string; de: string }
type Get = (id: string) => ExInfo | undefined
const uniq = <T,>(l: T[]) => [...new Set(l)]
const top = (l: string[]) => { const m = new Map<string, number>(); l.forEach(x => m.set(x, (m.get(x) ?? 0) + 1)); return [...m].sort((a, b) => b[1] - a[1]).map(x => x[0]) }
export const exIds = (d: Doc) => uniq(d.days.flatMap(x => x.items.map(i => i.ex)))
export const musclesOf = (d: Doc, get: Get) => top(d.days.flatMap(x => x.items.flatMap(i => { const e = get(i.ex); const m = e?.primary ?? i.def?.primary; return m ? Array(i.sets).fill(m) as string[] : [] })))
export const gearOf = (d: Doc, get: Get) => top(d.days.flatMap(x => x.items.flatMap(i => get(i.ex)?.equipment ?? i.def?.equipment ?? []))).filter(x => x !== 'Körpergewicht')
/** Schätzung mit Pausen und Umbau, ohne Aufwärmen. Dieselbe Rechnung wie bei Vorlagen. */
export const daySec = (d: PDay) => d.steps ? 0 : d.items.reduce((n, i) => n + 90 + i.sets * ((i.sec ?? 40) + i.rest), 0)
export const minutesOf = (d: Doc, steps: (d: PDay) => number, warm: (id?: string | null) => number) => { const l = d.days.map(x => (x.steps ? steps(x) : daySec(x)) + warm(x.warm) + warm(x.cool)); return l.length ? Math.max(5, Math.round(l.reduce((a, b) => a + b, 0) / l.length / 300) * 5) : 0 }
export const phaseAt = (d: Doc, week: number) => { const n = d.phases.findIndex(p => week <= p.to); return n < 0 ? Math.max(0, d.phases.length - 1) : n }
/** Sätze einer Übung in einer Phase, nie unter zwei und nie über sechs */
export const setsIn = (n: number, p?: Phase) => (p?.sets ? Math.min(6, Math.max(Math.min(2, n), n + p.sets)) : n)
export const repText = (i: PSet) => (i.sec ? `${i.sec} s` : i.lo === i.hi ? `${i.hi}` : `${i.lo}–${i.hi}`)

/* ---------- Fortschritt ---------- */
export interface Done { tpl: string; at: number; id: string }
export interface Progress { done: number; total: number; week: number; /** Nächste Einheit */ next: { week: number; day: PDay } | null; marks: (Done | null)[][] }
/** Jede Einheit zählt für den frühesten noch offenen Termin ihrer Art. Reihenfolge und Wochentag sind frei. */
export function progress(r: Pick<Run, 'doc' | 'tpl' | 'at'>, done: Done[]): Progress {
  const days = r.doc.days; const marks: (Done | null)[][] = Array.from({ length: r.doc.weeks }, () => days.map(() => null)); const l = done.filter(x => x.at >= r.at - 6e4).sort((a, b) => a.at - b.at)
  for (const x of l) { const k = days.findIndex(d => r.tpl[d.id] === x.tpl); if (k < 0) continue; const w = marks.findIndex(m => !m[k]); if (w >= 0) marks[w][k] = x }
  let next: Progress['next'] = null; for (let w = 0; w < marks.length && !next; w++) for (let k = 0; k < days.length; k++) if (!marks[w][k]) { next = { week: w + 1, day: days[k] }; break }
  const n = marks.flat().filter(Boolean).length; return { done: n, total: r.doc.weeks * days.length, week: next?.week ?? r.doc.weeks, next, marks }
}

/* ---------- Remix ---------- */
/** Verständliche Liste der Unterschiede zwischen Original und eigener Fassung */
export function diff(a: Doc, b: Doc, name: (id: string) => string): string[] {
  const out: string[] = []; const pl = (n: number, x: string, y: string) => `${n} ${n === 1 ? x : y}`
  if (a.name !== b.name) out.push(`Name: ${b.name}`); if (a.weeks !== b.weeks) out.push(`${pl(b.weeks, 'Woche', 'Wochen')} statt ${a.weeks}`); if (a.days.length !== b.days.length) out.push(`${pl(b.days.length, 'Trainingstag', 'Trainingstage')} statt ${a.days.length}`)
  const gone = a.days.filter(d => !b.days.some(x => x.id === d.id)); const add = b.days.filter(d => !a.days.some(x => x.id === d.id)); gone.forEach(d => out.push(`Entfällt: ${d.name}`)); add.forEach(d => out.push(`Neu: ${d.name}`))
  const both = b.days.filter(d => a.days.some(x => x.id === d.id)); const ord = both.map(d => a.days.findIndex(x => x.id === d.id)); if (ord.some((x, i) => i && x < ord[i - 1])) out.push(`Reihenfolge: ${b.days.map(d => d.name).join(', ')}`)
  for (const d of both) { const o = a.days.find(x => x.id === d.id)!; const p = `${d.name}: `; if (o.name !== d.name) out.push(`${o.name} heißt jetzt ${d.name}`); const A = new Map(o.items.map(i => [i.ex, i])); const B = new Map(d.items.map(i => [i.ex, i])); const minus = o.items.filter(i => !B.has(i.ex)); const plus = d.items.filter(i => !A.has(i.ex))
    // Gleiche Stelle, andere Übung: das ist ein Tausch
    for (const x of [...plus]) { const k = d.items.indexOf(x); const was = minus.find(m => o.items.indexOf(m) === k); if (was) { out.push(`${p}${name(x.ex)} statt ${name(was.ex)}`); minus.splice(minus.indexOf(was), 1); plus.splice(plus.indexOf(x), 1) } }
    minus.forEach(x => out.push(`${p}ohne ${name(x.ex)}`)); plus.forEach(x => out.push(`${p}zusätzlich ${name(x.ex)}`))
    for (const i of d.items) { const x = A.get(i.ex); if (!x) continue; if (x.sets !== i.sets) out.push(`${p}${name(i.ex)}, ${pl(i.sets, 'Satz', 'Sätze')} statt ${x.sets}`); if (repText(x) !== repText(i)) out.push(`${p}${name(i.ex)}, ${repText(i)} statt ${repText(x)}${i.sec ? '' : ' Wdh.'}`); if (x.rest !== i.rest) out.push(`${p}${name(i.ex)}, ${i.rest} s Pause statt ${x.rest} s`) }
    if ((o.warm ?? null) !== (d.warm ?? null)) out.push(`${p}${d.warm ? 'anderes Warm-up' : 'ohne Warm-up'}`)
    const so = o.items.filter(i => B.has(i.ex)).map(i => i.ex).join(); if (so !== d.items.filter(i => A.has(i.ex)).map(i => i.ex).join()) out.push(`${p}andere Reihenfolge der Übungen`)
  }
  return out
}
/** Trainingstage verringern. Die Übungen der entfallenden Tage wandern dorthin, wo ihre Muskelgruppe schon vorkommt, doppelte entfallen. */
export function fewerDays(d: Doc, n: number, get: Get, cap = 8): Doc {
  if (n >= d.days.length || n < 1) return d; const keep = structuredClone(d.days.slice(0, n)); const have = new Set(keep.flatMap(x => x.items.map(i => i.ex))); const volume = new Map<string, number>(); keep.forEach(x => x.items.forEach(i => { const m = get(i.ex)?.primary; if (m) volume.set(m, (volume.get(m) ?? 0) + i.sets) }))
  for (const i of d.days.slice(n).flatMap(x => x.items)) { if (have.has(i.ex)) continue; const m = get(i.ex)?.primary ?? ''; if ((volume.get(m) ?? 0) >= 9) continue
    const to = [...keep].filter(x => x.items.length < cap && !x.steps).sort((a, b) => a.items.filter(y => get(y.ex)?.primary === m).length - b.items.filter(y => get(y.ex)?.primary === m).length || a.items.length - b.items.length)[0]; if (!to) break; to.items.push({ ...structuredClone(i), ss: null }); have.add(i.ex); volume.set(m, (volume.get(m) ?? 0) + i.sets) }
  return { ...d, days: spread(keep) }
}
const PAT = [[0], [0, 3], [0, 2, 4], [0, 1, 3, 4], [0, 1, 2, 4, 5], [0, 1, 2, 3, 4, 5], [0, 1, 2, 3, 4, 5, 6]]
/** Trainingstage mit sinnvollen Pausen auf die Woche verteilen */
export const spread = (l: PDay[]): PDay[] => l.map((x, i) => ({ ...x, at: PAT[Math.min(6, l.length - 1)][i] ?? i }))
/** Einer Muskelgruppe mehr Raum geben: ein Satz mehr bei ihren Übungen, sie kommen früher dran */
export const prioritize = (d: Doc, m: string, get: Get): Doc => ({ ...d, days: d.days.map(x => { const hit = x.items.filter(i => get(i.ex)?.primary === m && !i.ss); if (!hit.length) return x; const rest = x.items.filter(i => !hit.includes(i)); const first = rest.slice(0, 1); return { ...x, items: [...first, ...hit.map(i => ({ ...i, sets: Math.min(6, i.sets + 1) })), ...rest.slice(1)] } }) })
/** Fehlende Geräte ersetzen, zuerst durch die vorgesehenen Alternativen */
export function fitGear(d: Doc, have: Set<string>, get: Get, find: (id: string, used: Set<string>) => string | null): { doc: Doc; missing: string[] } {
  const missing: string[] = []; const days = d.days.map(x => { const used = new Set(x.items.map(i => i.ex)); return { ...x, items: x.items.flatMap(i => { const e = get(i.ex); if (!e || e.equipment === 'Körpergewicht' || have.has(e.equipment)) return [i]; const alt = i.alt?.find(a => { const q = get(a); return q && (q.equipment === 'Körpergewicht' || have.has(q.equipment)) && !used.has(a) }) ?? find(i.ex, used); if (!alt) { missing.push(e.de); return [i] } used.add(alt); return [{ ...i, ex: alt, alt: [i.ex, ...(i.alt ?? []).filter(a => a !== alt)], sec: undefined, ...(i.sec ? { lo: 10, hi: 15 } : {}) }] }) } }); return { doc: { ...d, days }, missing: uniq(missing) }
}

/* ---------- Daily Mix ---------- */
/** Fester Zufall aus Tag und Person. Am selben Tag kommt immer dieselbe Auswahl heraus. */
export const seedOf = (s: string) => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) } return h >>> 0 }
export const rnd = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
export interface Taste { goal: string; level: number; gear: Set<string>; days: number; minutes: number | null; muscles: string[]; saved: Set<string>; done: Set<string> }
export interface Card { id: string; doc: Doc; min: number; muscles: string[]; gear: string[] }
/** Passung mit nachvollziehbarem Grund. Ohne Einwilligung wird diese Funktion nicht aufgerufen. */
export function fit(c: Card, t: Taste): { s: number; why: string } {
  const r: [number, string][] = []; const miss = c.gear.filter(g => !t.gear.has(g)).length; let s = miss ? -1.5 * miss : 0.6
  if (c.doc.days.length === t.days) r.push([2, `Passend zu deinen ${t.days} Trainingstagen`]); else s -= Math.abs(c.doc.days.length - t.days) * 0.4
  if (t.level && c.doc.level === t.level) r.push([1.2, `Für dein Niveau: ${LEVEL[t.level]}`]); else if (t.level) s -= Math.abs(c.doc.level - t.level) * 0.8
  if (t.goal && goalHit(t.goal, c.doc.goal)) r.push([1.6, `Passt zu deinem Ziel ${t.goal}`])
  if (t.minutes && Math.abs(c.min - t.minutes) <= 10) r.push([1.3, `Etwa ${c.min} Minuten, wie du meistens trainierst`]); const m = t.muscles.find(x => c.muscles.slice(0, 2).includes(x)); if (m) r.push([1, `Viel ${m}, wie in deinen letzten Trainings`])
  if (!miss && c.gear.length === 0) r.push([0.5, 'Ohne Geräte']); if (t.done.has(c.id)) s -= 1.5; if (t.saved.has(c.id)) s += 0.4; r.sort((a, b) => b[0] - a[0]); return { s: s + r.reduce((n, x) => n + x[0], 0), why: r[0]?.[1] ?? (miss ? '' : 'Mit deinen Geräten machbar') }
}
const goalHit = (mine: string, g: Goal) => { const m = mine.toLowerCase(); return (/kraft|stark/.test(m) && g === 'Kraft') || (/muskel|aufbau|masse/.test(m) && g === 'Muskelaufbau') || (/fit|gesund|einstieg/.test(m) && (g === 'Einstieg' || g === 'Ausdauer')) || (/beweg|mobil/.test(m) && g === 'Beweglichkeit') || (/ausdauer|lauf|hybrid/.test(m) && g === 'Ausdauer') }
export function dailyMix(cards: Card[], day: string, who: string, t: Taste | null, n = 4): { c: Card; why: string }[] { return cards.map(c => { const f = t ? fit(c, t) : { s: 0, why: '' }; return { c, why: f.why, k: f.s + rnd(seedOf(`${day}|${who}|${c.id}`))() * (t ? 2.4 : 1) } }).filter(x => !t || x.k > -1).sort((a, b) => b.k - a.k || a.c.id.localeCompare(b.c.id)).slice(0, n).map(({ c, why }) => ({ c, why })) }

/* ---------- Suche ---------- */
/** Ähnlichkeit über Buchstabenpaare, verzeiht Tippfehler */
export function near(a: string, b: string): number { const p = (s: string) => { const t = ` ${s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')} `; const m = new Map<string, number>(); for (let i = 0; i < t.length - 1; i++) { const k = t.slice(i, i + 2); m.set(k, (m.get(k) ?? 0) + 1) } return m }; const A = p(a); let best = 0; for (const w of [b, ...b.split(/\s+/)]) { const B = p(w); let c = 0; let n = 0; A.forEach((v, k) => { c += Math.min(v, B.get(k) ?? 0); n += v }); B.forEach(v => { n += v }); best = Math.max(best, (2 * c) / n) } return best }

/* ---------- Weitergeben ---------- */
/** Eigene Übungen beschreiben, damit andere sie anlegen können. Mitgelieferte brauchen das nicht. */
export const withDefs = (d: Doc, own: (id: string) => PSet['def'] | null): Doc => ({ ...d, days: d.days.map(x => ({ ...x, items: x.items.map(i => { const def = own(i.ex); return def ? { ...i, def } : i }) })) })
const st = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : ''); const it = (v: unknown, lo: number, hi: number, d: number) => { const n = Math.round(Number(v)); return v != null && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d }
/** Fremde Daten aus einem Link streng prüfen, nur Bekanntes übernehmen */
export function cleanDoc(v: unknown): Doc | null {
  const o = v as Record<string, unknown> | null; if (!o || typeof o !== 'object' || !Array.isArray(o.days) || !o.days.length || o.days.length > 7 || !st(o.name, 60)) return null
  const days = (o.days as Record<string, unknown>[]).map((x, n): PDay => ({ id: st(x.id, 40) || `t${n}`, name: st(x.name, 40) || `Tag ${n + 1}`, focus: st(x.focus, 80), at: it(x.at, 0, 6, n), warm: /^rt-/.test(st(x.warm, 40)) ? st(x.warm, 40) : null, cool: /^rt-/.test(st(x.cool, 40)) ? st(x.cool, 40) : null, ...(Array.isArray(x.steps) && x.steps.length ? { steps: (x.steps as unknown[][]).slice(0, 40).map(s => [st(s?.[0], 40), it(s?.[1], 1, 3600, 30)] as [string, number]) } : {}),
    items: (Array.isArray(x.items) ? x.items as Record<string, unknown>[] : []).slice(0, 20).filter(i => st(i.ex, 60)).map((i): PSet => { const f = i.def as Record<string, unknown> | undefined; return { ex: st(i.ex, 60), sets: it(i.sets, 1, 10, 3), lo: it(i.lo, 0, 200, 8), hi: it(i.hi, 0, 200, 12), rest: it(i.rest, 0, 900, 90), ...(i.sec ? { sec: it(i.sec, 1, 3600, 30) } : {}), ...(i.ss ? { ss: st(i.ss, 8) } : {}), ...(st(i.note, 160) ? { note: st(i.note, 160) } : {}), ...(Array.isArray(i.alt) ? { alt: i.alt.slice(0, 6).map(a => st(a, 60)) } : {}), ...(f && typeof f === 'object' && st(f.de, 80) ? { def: { de: st(f.de, 80), en: st(f.en, 80), kind: ['weight', 'bw', 'bwplus', 'assist', 'time', 'distance'].includes(f.kind as string) ? f.kind as string : 'weight', unilateral: f.unilateral === true, primary: st(f.primary, 30), secondary: [], equipment: st(f.equipment, 30) } } : {}) } }) })).filter(x => x.items.length || x.steps)
  if (!days.length) return null; const weeks = it(o.weeks, 1, 52, 4); const G: Goal[] = ['Kraft', 'Muskelaufbau', 'Einstieg', 'Ausdauer', 'Beweglichkeit']; const PL: Place[] = ['Studio', 'Zuhause', 'Überall']
  return { name: st(o.name, 60), desc: st(o.desc, 160), about: st(o.about, 1200), goal: G.find(g => g === o.goal) ?? 'Muskelaufbau', level: it(o.level, 1, 3, 2) as 1 | 2 | 3, place: PL.find(p => p === o.place) ?? 'Studio', weeks, days, color: /^#[0-9a-f]{6}$/i.test(st(o.color, 7)) ? st(o.color, 7) : '#747c63', phases: (Array.isArray(o.phases) ? o.phases as Record<string, unknown>[] : []).slice(0, 12).map((p): Phase => ({ to: it(p.to, 1, weeks, weeks), name: st(p.name, 40), text: st(p.text, 240), ...(p.sets ? { sets: it(p.sets, -3, 3, 0) } : {}), ...(Array.isArray(p.main) && p.main.length === 2 ? { main: [it(p.main[0], 1, 50, 5), it(p.main[1], 1, 50, 5)] as [number, number] } : {}) })) }
}

/* ---------- Dauer und Wochen ---------- */
/** Auf eine Zieldauer bringen: erst Sätze bei Nebenübungen, dann ganze Nebenübungen. Die ersten beiden Übungen bleiben. Bei mehr Zeit kommen Sätze dazu. */
export function fitMinutes(d: Doc, min: number, len: (x: PDay) => number): Doc {
  return { ...d, days: d.days.map(x => { if (x.steps) return x; const y = structuredClone(x); const long = () => len(y); let n = 0
    while (long() > min && n++ < 80) { const c = y.items.map((i, k) => ({ i, k })).filter(o => o.i.sets > 2).sort((a, b) => b.i.sets - a.i.sets || b.k - a.k); const side = c.filter(o => o.k > 0); if (side.length && (y.items.length <= 3 || side[0].i.sets > 3)) side[0].i.sets--; else if (y.items.length > 2) y.items.pop(); else if (c.length) c[0].i.sets--; else break }
    while (long() < min - 5 && n++ < 120) { const c = y.items.filter(i => i.sets < 5).sort((a, b) => a.sets - b.sets)[0]; if (!c) break; c.sets++; if (long() > min + 2) { c.sets--; break } } return { ...y, items: loose(y.items) } }) }
}
/** Übrig gebliebene Hälften eines Supersatzes lösen */
export const loose = (l: PSet[]) => l.map((i, k) => (i.ss && l[k - 1]?.ss !== i.ss && l[k + 1]?.ss !== i.ss ? { ...i, ss: null } : i))
/** Andere Länge: die Phasen behalten ihr Verhältnis */
export function setWeeks(d: Doc, w: number): Doc { const p = d.phases.map(x => ({ ...x, to: Math.max(1, Math.round((x.to * w) / d.weeks)) })).filter((x, k, l) => !l[k + 1] || l[k + 1].to > x.to || k === l.length - 1); if (p.length) p[p.length - 1].to = w; return { ...d, weeks: w, phases: p } }
