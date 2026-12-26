import type { FuelPrefs, Nut, OwnRecipe } from '../lib/types'
import R1 from './data/rezepte-1.txt?raw'
import R2 from './data/rezepte-2.txt?raw'
import R3 from './data/rezepte-3.txt?raw'
import ING from './data/zutaten.txt?raw'
import VAL from './data/werte.json'
import { NONE, nutOf, scale, sum, type NKey } from './core'
import { num } from '../lib/format'

export const ALLERGENS: Record<string, string> = { A: 'Gluten', B: 'Krebstiere', C: 'Ei', D: 'Fisch', E: 'Erdnüsse', F: 'Soja', G: 'Milch und Laktose', H: 'Schalenfrüchte', L: 'Sellerie', M: 'Senf', N: 'Sesam', O: 'Sulfite', P: 'Lupinen', R: 'Weichtiere' }
export const AISLES: [string, string][] = [['O', 'Obst und Gemüse'], ['M', 'Milchprodukte'], ['F', 'Fleisch und Fisch'], ['G', 'Getreide'], ['T', 'Tiefkühlprodukte'], ['D', 'Getränke'], ['S', 'Sonstiges']]
export const EQUIP: [string, string][] = [['h', 'Herd'], ['b', 'Backrohr'], ['m', 'Mixer'], ['w', 'Mikrowelle'], ['k', 'Wasserkocher']]
export const CUISINES: [string, string][] = [['at', 'Österreichisch'], ['al', 'Alltag'], ['it', 'Italienisch'], ['gr', 'Griechisch'], ['or', 'Orientalisch'], ['in', 'Indisch'], ['as', 'Asiatisch'], ['me', 'Mexikanisch'], ['am', 'Amerikanisch']]
export const LEVEL = ['', 'Einfach', 'Mittel', 'Fortgeschritten']

export interface Ing { key: string; name: string; code: string; aisle: string; diet: 'p' | 'v' | 'f' | 'm'; pork: boolean; has: string[]; may: string[]; units: { name: string; g: number }[]; eur: number | null; n: Nut | null }
const V = VAL as unknown as Record<string, [string, ...(number | null)[]]>
export const INGS = new Map<string, Ing>(ING.trim().split('\n').map(l => {
  const [key, name, code, aisle, kind, all = '', units = '', eur = ''] = l.split('|'); const [has, may = ''] = all.split('?')
  return [key, { key, name, code, aisle, diet: kind[0] as Ing['diet'], pork: kind.includes('s'), has: [...has], may: [...may], units: units ? units.split(';').map(u => { const [n, g] = u.split(':'); return { name: n === 'el' ? 'EL' : n === 'tl' ? 'TL' : n, g: Number(g) } }) : [], eur: eur ? Number(eur) : null, n: V[code] ? nutOf(V[code].slice(1) as (number | null)[]) : null }]
}))
const LIQUID = new Set(['milch', 'vollmilch', 'haferdrink', 'sojadrink', 'mandeldrink', 'orangensaft', 'wasser', 'buttermilch', 'kokosmilch', 'passata', 'obers', 'sojasauce', 'essig', 'balsamico', 'zitronensaft', 'limettensaft'])
export const isLiquid = (k?: string | null) => !!k && LIQUID.has(k)

export interface RIng { key: string | null; name: string; g: number | null; per: 'g' | 'ml'; units: { name: string; g: number }[]; aisle: string; eur: number | null; n: Nut | null }
export interface Recipe {
  id: string; name: string; slots: string; portions: number; min: number; wait: number; level: number; img: string; photo?: string | null; equip: string[]; tags: string; cuisine: string; ings: RIng[]; steps: string[]; swap: string; keep: string; keepDays: number; freeze: boolean
  /** Nährwerte je Portion */ n: Nut; missing: Set<NKey>; /** Gewicht je Portion, roh oder bei eigenen Rezepten nach dem Kochen */ g: number; cooked: boolean
  has: string[]; may: string[]; unclear: boolean; diet: Ing['diet']; pork: boolean; own?: boolean; pre: boolean
}
function keepText(h: string): [string, number, boolean] {
  const m = /^(k?)(\d+)\s*(t?)\b\s*(.*)$/.exec(h); if (!m) return [h, 0, false]; const n = Number(m[2]); const more = m[4] ? ` ${m[4]}` : ''
  if (m[1]) return [`Im Kühlschrank ${n === 1 ? 'einen Tag' : `${n} Tage`} haltbar.${m[3] ? ' Eignet sich zum Einfrieren, bis zu drei Monate.' : ''}${more}`, n, !!m[3]]
  return [n ? (m[4] || `${n === 1 ? 'Einen Tag' : `${n} Tage`} haltbar.`) : `Am besten frisch essen.${more}`, n > 5 ? n : 0, false]
}
function parse(text: string): Recipe[] {
  return text.trim().split(/\n(?=#)/).map(b => {
    const [h, il, st, ...rest] = b.split('\n'); const [id, name, slots, por, min, lvl, img, eq, tags, cuisine] = h.slice(1).split('|'); const portions = Number(por); const [m, w = '0'] = min.split('+')
    const src: Ing[] = []; const ings = il.split(',').map(x => {
      const [k, a] = x.trim().split(' '); const i = INGS.get(k); if (!i) throw new Error(`Unbekannte Zutat ${k} in ${id}`); src.push(i)
      const g = a == null ? null : a.endsWith('x') ? parseFloat(a) * (i.units.find(u => /^[A-ZÄÖÜc]/.test(u.name) && u.name !== 'EL' && u.name !== 'TL')?.g ?? NaN) : Number(a)
      if (g != null && !(g > 0)) throw new Error(`Menge von ${k} in ${id}`); if (g != null && !i.n) throw new Error(`Nährwerte von ${k} in ${id}`)
      return { key: k, name: i.name, g, per: isLiquid(k) ? 'ml' as const : 'g' as const, units: i.units, aisle: i.aisle, eur: i.eur, n: i.n }
    })
    const s = sum(ings.filter(i => i.g != null && i.key !== 'wasser').map(i => scale(i.n!, i.g! / 100))); const get = (p: string) => rest.find(r => r.startsWith(p))?.slice(p.length).trim() ?? ''; const [keep, keepDays, freeze] = keepText(get('H:'))
    const has = [...new Set(src.flatMap(i => i.has))].sort(); const may = [...new Set(src.flatMap(i => i.may))].filter(x => !has.includes(x)).sort()
    return { id, name, slots, portions, min: Number(m), wait: Number(w), level: Number(lvl), img, equip: [...eq].filter(x => x !== '-'), tags, cuisine, ings, steps: st.split(' / '), swap: get('T:'), keep, keepDays, freeze, n: scale(s.n, 1 / portions), missing: new Set<NKey>(), g: ings.reduce((n, i) => n + (i.g ?? 0), 0) / portions, cooked: false, has, may, unclear: may.length > 0, diet: dietOf(src.map(i => i.diet)), pork: src.some(i => i.pork), pre: src.some(i => i.name.includes('vorg')) }
  })
}
const RANK = { p: 0, v: 1, f: 2, m: 3 }
const dietOf = (l: Ing['diet'][]) => l.reduce<Ing['diet']>((a, b) => (RANK[b] > RANK[a] ? b : a), 'p')
export const LIB: Recipe[] = [R1, R2, R3].flatMap(parse)
export const LIBMAP = new Map(LIB.map(r => [r.id, r]))

/** Eigenes Rezept in dieselbe Form bringen. Mit Kochgewicht gelten die Angaben je 100 g für das fertige Gericht. */
export function fromOwn(o: OwnRecipe): Recipe {
  const s = sum(o.ings.map(i => scale(i.b, i.g / 100))); const raw = o.ings.reduce((n, i) => n + i.g, 0); const w = o.weight ?? raw; const p = Math.max(1, o.portions); const lib = o.ings.map(i => (i.key ? INGS.get(i.key) : undefined)); const unclear = o.ings.some((i, k) => !lib[k] && !i.allergensKnown)
  const has = [...new Set(o.ings.flatMap((i, k) => lib[k]?.has ?? i.allergens ?? []))].sort()
  return {
    id: o.id, name: o.name, slots: o.slots || 'FMAS', portions: p, min: o.min, wait: 0, level: 1, img: '', photo: o.photo, equip: [], tags: o.quick ? 'Q' : '', cuisine: '', own: true, pre: false,
    ings: o.ings.map((i, k) => ({ key: i.key ?? null, name: i.name, g: i.g, per: i.per, units: i.units ?? [], aisle: lib[k]?.aisle ?? 'S', eur: lib[k]?.eur ?? null, n: i.b })), steps: o.steps.filter(Boolean), swap: '', keep: '', keepDays: 0, freeze: false,
    n: o.ings.length ? scale(s.n, 1 / p) : NONE, missing: s.missing, g: w / p, cooked: o.weight != null, has, may: [], unclear, diet: lib.every(Boolean) && lib.length ? dietOf(lib.map(i => i!.diet)) : 'm', pork: lib.some(i => i?.pork) || lib.some(i => !i),
  }
}

/** Menge lesbar: Stück und Löffel, wo es passt, sonst Gramm oder Milliliter */
export function amountText(i: Pick<RIng, 'g' | 'per' | 'units'>, k = 1): string {
  if (i.g == null) return ''; const g = i.g * k; const u = i.units.find(x => x.name !== 'EL' && x.name !== 'TL' && x.name !== 'cm' && x.g >= 3)
  const show = (n: number, name: string) => `${num(n, 2).replace(/^0,25$/, '¼').replace(/^0,5$/, '½').replace(/^0,75$/, '¾')} ${n > 1 ? PL[name] ?? name : name}`; const base = `${num(g < 10 ? Math.round(g * 10) / 10 : g < 100 ? Math.round(g) : Math.round(g / 5) * 5, 1)} ${i.per}`
  if (u) { const n = Math.round((g / u.g) * 4) / 4; if (n > 0 && Math.abs(n * u.g - g) / g < (n < 3 ? 0.13 : 0.04)) return `${show(n, u.name)} (${base})` }
  for (const s of ['EL', 'TL']) { const v = i.units.find(x => x.name === s); if (!v) continue; const n = Math.round((g / v.g) * 2) / 2; if (n >= 0.5 && n <= 4 && Math.abs(n * v.g - g) / g < 0.13) return `${show(n, s)} (${base})` }
  return base
}
const PL: Record<string, string> = { Scheibe: 'Scheiben', Zehe: 'Zehen', Stange: 'Stangen', Dose: 'Dosen', Rippe: 'Rippen' }

/** Kosten aus Richtwerten je Kilo oder deinen eigenen Preisen. Keine Supermarktpreise. */
export function cost(r: Recipe, prices: Record<string, number>): { eur: number | null; own: boolean } {
  let e = 0; let own = false; for (const i of r.ings) { if (i.g == null || i.key === 'wasser') continue; const p = (i.key && prices[i.key]) ?? i.eur; if (p == null || p === '') return { eur: null, own }; if (i.key && prices[i.key] != null) own = true; e += (i.g / 1000) * p }
  return { eur: e / r.portions, own }
}

/* ---------- Kategorien und Filter ---------- */
const share = (r: Recipe) => (r.n.kcal && r.n.p != null ? (r.n.p * 4) / r.n.kcal : 0)
export const isProtein = (r: Recipe) => (r.n.p ?? 0) >= 25 || ((r.n.p ?? 0) >= 12 && share(r) >= 0.25)
export const main = (r: Recipe) => r.ings.filter(i => i.g != null && i.key !== 'wasser' && !/^(rapsoel|olivenoel|sesamoel|butter|essig|zitronensaft|limettensaft|senf|honig|zucker|knoblauch|ingwer|petersilie|schnittlauch|basilikum|bruehe|sojasauce|sesam|backpulver|leinsamen)$/.test(i.key ?? '')).length
const cheap = (r: Recipe, pr: Record<string, number>) => { const c = cost(r, pr).eur; return c != null && c <= 1.6 }
const tag = (t: string) => (r: Recipe) => r.tags.includes(t)
export type Cat = [string, string, (r: Recipe, prices: Record<string, number>) => boolean]
export const CATS: Cat[] = [
  ['quick', 'Quick Meals', tag('Q')], ['fr', 'Frühstück', r => r.slots.includes('F')], ['mi', 'Mittagessen', r => r.slots.includes('M')], ['ab', 'Abendessen', r => r.slots.includes('A')], ['sn', 'Snacks', r => r.slots.includes('S')], ['pro', 'High Protein', isProtein], ['pre', 'Pre-Workout', tag('V')], ['post', 'Post-Workout', tag('N')], ['prep', 'Meal Prep', tag('P')],
  ['u15', 'Unter 15 Minuten', r => r.min + r.wait <= 15], ['cheap', 'Preiswert', cheap], ['nocook', 'Ohne Kochen', r => !r.own && !r.equip.length], ['veg', 'Vegetarisch', r => r.diet === 'v' || r.diet === 'p'], ['vegan', 'Vegan', r => r.diet === 'p'], ['sweet', 'Süßes', tag('Z')], ['at', 'Österreichische Küche', r => r.tags.includes('O') || r.cuisine === 'at'],
]
export const FILTERS: Cat[] = [
  ['5', 'Unter 5 Minuten', r => r.min + r.wait <= 5], ['10', 'Unter 10 Minuten', r => r.min + r.wait <= 10], ['15', 'Unter 15 Minuten', r => r.min + r.wait <= 15], ['20', 'Unter 20 Minuten', r => r.min + r.wait <= 20], ['i5', 'Maximal 5 Zutaten', r => main(r) <= 5], ['raw', 'Ohne Kochen', r => !r.own && !r.equip.length], ['mw', 'Nur Mikrowelle', r => r.equip.join('') === 'w'], ['pan', 'Nur eine Pfanne', tag('1')],
  ['cheap', 'Besonders günstig', cheap], ['pro', 'Proteinreich', isProtein], ['post', 'Ideal nach dem Training', tag('N')], ['go', 'Für unterwegs', tag('U')], ['dorm', 'Internatstauglich', r => !r.own && r.equip.every(e => e === 'w' || e === 'k')],
]

/** Harte Grenzen: Ernährungsweise, Allergien, Ausschlüsse, Geräte. Was hier nicht passt, schlägt RØK nie vor. */
export function allowed(r: Recipe, p: FuelPrefs, hide: string[] = []): boolean {
  if (hide.includes(r.id)) return false
  if (p.diet === 'vegan' && r.diet !== 'p') return false; if (p.diet === 'veg' && (r.diet === 'f' || r.diet === 'm')) return false; if (p.diet === 'pesc' && r.diet === 'm') return false; if (p.diet === 'nopork' && r.pork) return false
  if (p.allergens.length && (p.allergens.some(a => r.has.includes(a)) || (p.strict && (p.allergens.some(a => r.may.includes(a)) || (r.own && r.unclear))))) return false
  if (p.no.length && r.ings.some(i => p.no.some(x => x === i.key || (!INGS.has(x) && x.length > 2 && i.name.toLowerCase().includes(x.toLowerCase()))))) return false
  if (!r.equip.every(e => p.equip.includes(e))) return false; if (r.level > p.level) return false; if (p.dorm && !r.own && !r.equip.every(e => e === 'w' || e === 'k')) return false
  return true
}
/** Suche mit österreichischen und deutschen Bezeichnungen */
const SYN: [RegExp, string][] = [[/quark/g, 'topfen'], [/kartoffel\w*/g, 'erdäpfel'], [/hackfleisch|gehacktes/g, 'faschiert'], [/blumenkohl/g, 'karfiol'], [/aubergine\w*/g, 'melanzani'], [/aprikose\w*/g, 'marille'], [/pflaume\w*/g, 'zwetschke'], [/sahne/g, 'obers'], [/brötchen/g, 'semmel'], [/paradeiser/g, 'tomate'], [/pfannkuchen/g, 'palatschinken'], [/grüne bohnen/g, 'fisolen'], [/meerrettich/g, 'kren'], [/feldsalat/g, 'vogerl'], [/hähnchen|hendl/g, 'huhn'], [/hefe/g, 'germ']]
export const norm = (s: string) => { let t = s.toLowerCase().trim(); for (const [a, b] of SYN) t = t.replace(a, b); return t }
export function searchRecipes(l: Recipe[], q: string): Recipe[] {
  const w = norm(q).split(/\s+/).filter(Boolean); if (!w.length) return l
  return l.map(r => { const n = norm(r.name); const all = `${n} ${r.ings.map(i => norm(i.name)).join(' ')}`; return { r, s: w.every(x => all.includes(x) || (x === 'huhn' && /hühner|huhn/.test(all))) ? w.filter(x => n.includes(x)).length + 1 : 0 } }).filter(x => x.s).sort((a, b) => b.s - a.s).map(x => x.r)
}
