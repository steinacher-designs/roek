/* Eine Suche für alle Felder: Groß und klein egal, Umlaute in jeder Schreibweise, Teilwörter, deutsch und englisch. */
const base = (s: string) => s.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9ø]+/g, ' ').trim()
/** „drücken“, „druecken“ und „drucken“ ergeben dasselbe */
export const fold = (s: string) => base(s).replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u')
const tight = (s: string) => s.replace(/ /g, '')

/** Englische und verwandte Begriffe für Übungen, die nur einen deutschen Namen haben */
const ALSO: Record<string, string[]> = {
  arme: ['arm'], circle: ['kreis'], circles: ['kreis'], kreisen: ['kreis'], shoulder: ['schulter'], shoulders: ['schulter'], hip: ['hüft'], hips: ['hüft'], huefte: ['hüft'], hüfte: ['hüft'], ankle: ['sprunggelenk'], wrist: ['handgelenk'], neck: ['nacken'], back: ['rücken'], chest: ['brust'], leg: ['bein'], legs: ['bein'], calf: ['wade'], calves: ['wade'], glute: ['gesäß'], glutes: ['gesäß'], abs: ['bauch'], core: ['bauch'],
  stretch: ['dehn'], stretching: ['dehn'], dehnen: ['dehn'], rotation: ['dreh', 'rotation'], swing: ['pendel'], swings: ['pendel'], treadmill: ['laufband'], rowing: ['ruder'], rower: ['ruder'], bike: ['fahrrad', 'rad'], cycling: ['rad'], rope: ['seil'], running: ['lauf'], jogging: ['lauf'], lunge: ['ausfallschritt'], lunges: ['ausfallschritt'], squat: ['kniebeug', 'hocke'], squats: ['kniebeug', 'hocke'], bridge: ['brücke', 'bridge'], breathing: ['atm'], child: ['kindshaltung'], cobra: ['kobra'], pigeon: ['taube'],
  press: ['press', 'drück'], curl: ['curl'], curls: ['curl'], raise: ['heben', 'raise'], raises: ['heben', 'raise'], row: ['ruder', 'row'], rows: ['ruder', 'row'], dumbbell: ['kurzhantel'], barbell: ['langhantel'], cable: ['kabel'], machine: ['maschine'], bodyweight: ['körpergewicht'], bizeps: ['bizeps'], biceps: ['bizeps'], triceps: ['trizeps'],
}
const also = new Map(Object.entries(ALSO).map(([k, v]) => [fold(k), v.map(fold)]))
export interface Query { empty: boolean; words: string[][]; all: string }
export function query(q: string): Query { const f = fold(q); const words = f ? f.split(' ').map(t => [t, ...(also.get(t) ?? [])]) : []; return { empty: !f, words, all: tight(f) } }
/** 0 kein Treffer, sonst je höher desto besser. `name` zählt mehr als die übrigen Angaben. */
export function score(q: Query, name: string, rest = ''): number {
  if (q.empty) return 1
  const n = fold(name); const r = fold(rest); const nt = tight(n)
  if (nt === q.all) return 6
  if (nt.startsWith(q.all)) return 5
  if (n.split(' ').some(w => w.startsWith(q.all)) || nt.includes(q.all)) return 4
  if (q.words.every(l => l.some(t => n.includes(t)))) return 3
  if (tight(r).includes(q.all) || q.words.every(l => l.some(t => n.includes(t) || r.includes(t)))) return 2
  return 0
}
/** Tippfehler nur berücksichtigen, wenn es sonst nichts gibt */
export function search<T>(list: T[], q: string, name: (x: T) => string, rest: (x: T) => string, similar?: (a: string, b: string) => number): { x: T; s: number }[] {
  const k = query(q); const hit = list.map(x => ({ x, s: score(k, name(x), rest(x)) })).filter(h => h.s > 0)
  if (hit.length || !similar || k.all.length < 4) return hit
  return list.map(x => ({ x, s: similar(q, name(x)) })).filter(h => h.s >= 0.5).map(h => ({ x: h.x, s: h.s / 2 }))
}
