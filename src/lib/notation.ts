import type { Exercise, ScanExercise, ScanSet, ScanTraining, SetType } from './types'
import { parseNum } from './format'

const N = String.raw`\d+(?:[.,]\d+)?`
const X = String.raw`\s*[x×X*]\s*`
const TY = String.raw`(?:(?<ty>[WADFB])\s?\d{0,2}[.:)]?\s+|(?<no>0?\d)[.:)]\s+)?`
const rx = (s: string) => new RegExp(s, 'iy')
// Reihenfolge ist wichtig: spezifische Schreibweisen zuerst
const PATTERNS: { re: RegExp; read: (g: Record<string, string>) => ScanSet[] }[] = [
  // 3x10 50kg · 3x8x80kg · 3x10 @ 60%
  { re: rx(String.raw`${TY}(?<n>\d{1,2})${X}(?<r>\d{1,3})\s*(?:[x×*@à]|mit|bei|a)?\s*(?<w>${N})\s*(?<u>kg|%)`), read: g => rep(g, Number(g.n), g.r) },
  // 80kg 3x8
  { re: rx(String.raw`${TY}(?<w>${N})\s*(?<u>kg|%)\s*(?<n>\d{1,2})${X}(?<r>\d{1,3})(?!\d|[.,]\d|\s*kg)`), read: g => rep(g, Number(g.n), g.r) },
  // 40kg x 8 · 40/8 · 42,5/6 · 60% x 5 · 80x8,8,7 · 80 x ?
  { re: rx(String.raw`${TY}(?<w>${N}|\?)\s*(?<u>kg|%)?(?:${X}|\s*\/\s*)(?<r>\d{1,3}(?!\d|[.,]\d{1,2}(?:\s*kg|%))|\?)(?<more>(?:\s?,\s?\d{1,2}(?!\d|[.,]\d{1,2}\s*(?:kg|%|[x×/])|\s*(?:kg|%|[x×/]))|\s?\/\s?\d{1,2}(?!\d|[.,]\d|\s*(?:kg|%|[x×])))+)?`), read: g => {
    const list = [g.r, ...(g.more ? g.more.split(/[,/]/).map(s => s.trim()).filter(Boolean) : [])]
    const a = parseNum(g.w)
    // „3x10“ ohne Gewicht: Sätze × Wiederholungen, das Gewicht bleibt offen
    if (!g.u && !g.ty && a != null && Number.isInteger(a) && a <= 6 && Number(g.r) >= 5 && !g.slash && list.length === 1) return Array.from({ length: a }, () => mk(g, null, g.r, ['weight']))
    return list.map(r => mk(g, g.w, r))
  } },
  // W1 30kg 10 · 30kg 10
  { re: rx(String.raw`${TY}(?<w>${N})\s*(?<u>kg|%)\s*[-:,]?\s*(?<r>\d{1,3}|\?)(?:\s*(?:wh|wdh\.?|reps?))?(?![\d.,x×%]|\s*kg)`), read: g => [mk(g, g.w, g.r)] },
  { re: rx(String.raw`(?<ty>[WADFB])\s?\d{0,2}[.:)]?\s+(?<w>${N})\s+(?<r>\d{1,3})(?![\d.,x×%])`), read: g => [mk(g, g.w, g.r)] },
]
function mk(g: Record<string, string>, wt: string | null, r: string, unsure: string[] = []): ScanSet {
  const v = wt == null ? null : parseNum(wt); const reps = parseNum(r); const u = [...unsure]
  if (wt != null && v == null) u.push('weight')
  if (reps == null) u.push('reps')
  const pct = g.u === '%'
  // Prozentangabe ohne Gewicht: nichts erfinden, das Gewicht muss geprüft werden
  if (pct) u.push('weight')
  if (v != null && !pct && v > 500) u.push('weight')
  if (reps != null && reps > 50) u.push('reps')
  return { type: ((g.ty?.toUpperCase() as SetType) || 'A'), weight: pct ? null : v, reps, pct: pct ? v : null, rest: null, unsure: [...new Set(u)] }
}
const rep = (g: Record<string, string>, n: number, r: string) => Array.from({ length: Math.min(n, 20) }, () => mk(g, g.w, r))

const REST = /\b(?:pause|p)\s*[:=]?\s*(\d+(?:[.,]\d+)?)\s*(min|m|s|sek|sec|")?/i
/** Satzangaben einer Zeile lesen */
export function parseSets(line: string): { sets: ScanSet[]; before: string; after: string } {
  let s = line.replace(/(\d)\s*[kK][qg9]\b/g, '$1kg').replace(/[„“”]/g, '"')
  let rest: number | null = null
  const m = s.match(REST); if (m && m.index != null) { const v = parseNum(m[1])!; rest = /^m/i.test(m[2] ?? '') ? v * 60 : v; s = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length) }
  const sets: ScanSet[] = []; let first = -1; let i = 0; let end = 0
  while (i < s.length) {
    if (i > 0 && /[\w.,]/.test(s[i - 1]) && /[\w]/.test(s[i])) { i++; continue }
    let hit = false
    for (const p of PATTERNS) {
      p.re.lastIndex = i; const r = p.re.exec(s)
      if (r) { const g = { ...r.groups } as Record<string, string>; if (r[0].includes('/')) g.slash = '1'; const got = p.read(g); got.forEach(x => (x.raw = r[0].trim())); sets.push(...got); if (first < 0) first = i; i = end = p.re.lastIndex; hit = true; break }
    }
    if (!hit) i++
  }
  if (rest != null) sets.forEach(x => (x.rest = rest))
  return { sets, before: first < 0 ? s : s.slice(0, first), after: first < 0 ? '' : s.slice(end) }
}
export function parseDate(s: string, today = new Date()): { date: string; unsure: boolean; match: string } | null {
  const p = (n: number) => String(n).padStart(2, '0')
  let m = s.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/)
  if (m) return valid(+m[1], +m[2], +m[3]) ? { date: `${m[1]}-${p(+m[2])}-${p(+m[3])}`, unsure: false, match: m[0] } : null
  m = s.match(/\b(\d{1,2})[./](\d{1,2})[./](\d{4}|\d{2})?(?!\d)/)
  if (!m) return null
  // „42,5/6“ und „40/8“ sind keine Daten: Schrägstrich nur mit Jahreszahl akzeptieren
  if (m[0].includes('/') && !m[3]) return null
  let y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : today.getFullYear()
  if (!valid(y, +m[2], +m[1])) return null
  if (!m[3] && new Date(y, +m[2] - 1, +m[1]) > today) y--
  return { date: `${y}-${p(+m[2])}-${p(+m[1])}`, unsure: !m[3], match: m[0] }
}
const valid = (y: number, m: number, d: number) => { const x = new Date(y, m - 1, d); return y > 1970 && x.getMonth() === m - 1 && x.getDate() === d }

/* ---------- Übungsnamen zuordnen ---------- */
const norm = (s: string) => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, ' ').trim()
const ALIAS: Record<string, string> = {
  'bd': 'bankdruecken', 'bench': 'bankdruecken', 'bankdr': 'bankdruecken', 'flachbank': 'bankdruecken', 'schraegbank': 'schraegbankdruecken', 'incline bench': 'schraegbankdruecken', 'kh bank': 'kh-bankdruecken', 'kb': 'kniebeugen', 'squat': 'kniebeugen', 'squats': 'kniebeugen', 'kniebeuge': 'kniebeugen', 'kh': 'kreuzheben',
  'deadlift': 'kreuzheben', 'rdl': 'rdl', 'rum kreuzheben': 'rdl', 'ohp': 'schulterdruecken', 'military press': 'schulterdruecken', 'klimmzug': 'klimmzuege', 'pullups': 'klimmzuege', 'pull ups': 'klimmzuege', 'latziehen': 'latzug', 'lat pulldown': 'latzug', 'langhantelrudern': 'rudern-lh', 'lh rudern': 'rudern-lh', 'rudern': 'rudern-kabel', 'kabelrudern': 'rudern-kabel', 'kh rudern': 'rudern-kh',
  'curls': 'bizeps-kh', 'bizeps': 'bizeps-kh', 'hammer curls': 'bizeps-hammer', 'sz curls': 'bizeps-sz', 'trizepsdruecken': 'trizeps-kabel', 'pushdown': 'trizeps-kabel', 'skullcrusher': 'trizeps-french', 'beinstrecken': 'beinstrecker', 'beinbeugen': 'beinbeuger', 'leg press': 'beinpresse', 'leg curl': 'beinbeuger', 'leg extension': 'beinstrecker', 'wadenheben': 'waden-stehend', 'waden': 'waden-stehend', 'hip thrust': 'hip-thrust', 'seitheben kh': 'seitheben', 'facepulls': 'face-pulls',
}
const grams = (s: string) => { const t = ` ${s} `; const o = new Map<string, number>(); for (let i = 0; i < t.length - 1; i++) o.set(t.slice(i, i + 2), (o.get(t.slice(i, i + 2)) ?? 0) + 1); return o }
export function similarity(a: string, b: string): number {
  const x = grams(norm(a)); const y = grams(norm(b)); let hit = 0; let n = 0
  x.forEach((v, k) => { hit += Math.min(v, y.get(k) ?? 0); n += v }); y.forEach(v => { n += v })
  return n ? (2 * hit) / n : 0
}
export function matchExercise(name: string, lib: Pick<Exercise, 'id' | 'de' | 'en'>[]): { id: string; score: number } | null {
  const q = norm(name); if (q.length < 2) return null
  if (ALIAS[q] && lib.some(e => e.id === ALIAS[q])) return { id: ALIAS[q], score: 1 }
  let best: { id: string; score: number } | null = null
  for (const e of lib) for (const t of [e.de, e.en]) { const s = norm(t) === q ? 1 : similarity(name, t); if (!best || s > best.score) best = { id: e.id, score: s } }
  return best && best.score >= 0.5 ? best : null
}

const NAMES = /\b(push|pull|legs|beine|oberk[öo]rper|unterk[öo]rper|upper(?: body)?|lower(?: body)?|full ?body|ganzk[öo]rper|r[üu]cken|brust|schultern?|arme)\b/i
export interface Line { text: string; conf?: number }
/** Gelesenen Text in Trainings gliedern. Nicht Lesbares bleibt leer und wird markiert. */
export function parseText(lines: (string | Line)[], lib: Pick<Exercise, 'id' | 'de' | 'en'>[], today = new Date()): ScanTraining[] {
  const out: ScanTraining[] = []; let t: ScanTraining | null = null; let ex: ScanExercise | null = null
  const begin = () => { t = { date: null, name: '', exercises: [], notes: '', unsure: ['date'] }; out.push(t); ex = null; return t }
  const nextIsBareSets = (i: number) => { for (let k = i + 1; k < lines.length; k++) { const n = lines[k]; const x = (typeof n === 'string' ? n : n.text).trim(); if (x) { const q = parseSets(x); return q.sets.length > 0 && !/[a-zäöüß]{3,}/i.test(q.before) && !parseDate(x, today) } } return false }
  for (const [li, l] of lines.entries()) {
    const { text, conf } = typeof l === 'string' ? { text: l, conf: undefined } : l
    let s = text.replace(/\s+/g, ' ').trim(); if (!s) continue
    const weak = conf != null && conf < 75
    const d = parseDate(s, today)
    if (d) {
      if (!t || (t as ScanTraining).exercises.length || (t as ScanTraining).date) begin()
      t!.date = d.date; t!.unsure = d.unsure || weak ? ['date'] : []
      s = s.replace(d.match, ' ').replace(/\b(mo|di|mi|do|fr|sa|so|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)\b\.?,?/i, ' ').replace(/^[\s,:.–-]+|[\s,:.–-]+$/g, '')
      if (!s) continue
      if (!parseSets(s).sets.length) { t!.name = s; continue }
    }
    const p = parseSets(s)
    if (weak) p.sets.forEach(x => { x.unsure = [...new Set([...x.unsure, 'weight', 'reps'])] })
    const label = p.before.replace(/^\s*\d{1,2}\s*[.):/]\s*/, '').replace(/[\s:;,.|–-]+$/, '').replace(/^[\s|–-]+/, '').trim()
    if (!p.sets.length) {
      if (/^(satz|typ|zuvor|kg|wh|wdh|gewicht|übung|uebung)\b/i.test(s) && !/[a-z]{12,}/i.test(s)) continue
      const m = matchExercise(label, lib)
      if (NAMES.test(s) && s.length < 32 && (!m || m.score < 0.8)) { if (!t || (t as ScanTraining).exercises.length) { const keep = t; begin(); if (keep) t!.date = null } t!.name = s; continue }
      // Unleserliche Satzzeile: als leeren, markierten Satz zeigen statt verschweigen
      if (!m && ex && t && conf != null && /\d/.test(s)) { ex.sets.push({ type: 'A', weight: null, reps: null, pct: null, rest: null, unsure: ['weight', 'reps'], raw: s }); ex.note = [ex.note, `Nicht lesbar: ${s}`].filter(Boolean).join(' · '); continue }
      if (!m && ex && t && !(nextIsBareSets(li) && !/\d/.test(s) && s.length < 40)) { ex.note = [ex.note, s].filter(Boolean).join(' · '); continue }
      if (!t) begin()
      if (!m && !label) continue
      ex = { name: label, exerciseId: m?.id ?? null, sets: [], note: '', unsure: !m || m.score < 0.75 || weak ? ['name'] : [] }; t!.exercises.push(ex); continue
    }
    if (!t) begin()
    if (label.length > 1) {
      const m = matchExercise(label, lib)
      ex = { name: label, exerciseId: m?.id ?? null, sets: [], note: '', unsure: !m || m.score < 0.75 || weak ? ['name'] : [] }; t!.exercises.push(ex)
    } else if (!ex) { ex = { name: '', exerciseId: null, sets: [], note: '', unsure: ['name'] }; t!.exercises.push(ex) }
    ex!.sets.push(...p.sets)
    const tail = p.after.replace(/^[\s,;.|–-]+|[\s,;.|–-]+$/g, ''); if (tail.length > 2) ex!.note = [ex!.note, tail].filter(Boolean).join(' · ')
  }
  return out.filter(x => x.exercises.length)
}
