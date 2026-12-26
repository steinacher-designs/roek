import type { Food, FoodUnit, Nut } from '../lib/types'
import { db } from '../lib/db'
import { KEYS, nutOf } from './core'
import { INGS, isLiquid } from './recipes'

export const CACHE = 'roek-fuel'
const base = () => new URL(`${import.meta.env.BASE_URL}fuel/`, location.href).href
export const img = (k: string, small = false) => `${import.meta.env.BASE_URL}fuel/img/${k}${small ? '-s' : ''}.webp`
/** Datei aus dem eigenen Speicher, sonst laden und für offline ablegen */
export async function local(name: string): Promise<Response> {
  const u = base() + name; const c = 'caches' in globalThis ? await caches.open(CACHE).catch(() => null) : null; const hit = await c?.match(u); if (hit) return hit
  const r = await fetch(u); if (!r.ok) throw new Error('Diese Daten sind gerade nicht erreichbar.'); if (c) await c.put(u, r.clone()).catch(() => {}); return r
}

/* ---------- Bundeslebensmittelschlüssel, amtliche Durchschnittswerte ---------- */
type B = [string, string, ...(number | null)[]]
let bls: { r: B; n: string }[] | null = null; let load: Promise<void> | null = null
const FLIP: [RegExp, string][] = [[/topfen/g, 'quark'], [/erdäpfel|erdapfel/g, 'kartoffel'], [/faschierte\w*/g, 'hackfleisch'], [/karfiol/g, 'blumenkohl'], [/melanzani/g, 'aubergine'], [/marille\w*/g, 'aprikose'], [/zwetschke\w*/g, 'pflaume'], [/obers/g, 'sahne'], [/semmel(?!kn|br)/g, 'brötchen'], [/paradeiser/g, 'tomate'], [/palatschinke\w*/g, 'pfannkuchen'], [/fisole\w*/g, 'bohne grün'], [/kren\b/g, 'meerrettich'], [/vogerlsalat/g, 'feldsalat'], [/hendl|hühnerbrust/g, 'hähnchen'], [/germ\b/g, 'hefe'], [/brokkoli/g, 'broccoli'], [/karotten?/g, 'karotte'], [/weckerl/g, 'brötchen'], [/hüttenkäse/g, 'körniger frischkäse'], [/rote rüben?/g, 'rote bete'], [/kraut\b/g, 'kohl'], [/schwammerl/g, 'pilz'], [/nudeln?\b/g, 'teigwaren'], [/haferflocken/g, 'hafer flocken']]
export const toGerman = (s: string) => { let t = s.toLowerCase().trim(); for (const [a, b] of FLIP) t = t.replace(a, b); return t }
export async function loadBls() { load ??= local('bls.json').then(r => r.json()).then((l: B[]) => { bls = l.map(r => ({ r, n: r[1].toLowerCase() })) }).catch(e => { load = null; throw e }); return load }
const byCode = new Map([...INGS.values()].filter(i => i.code).map(i => [i.code, i]))
export function blsFood(r: B): Food {
  const i = byCode.get(r[0]); return { id: `bls:${r[0]}`, name: r[1], per: i ? (isLiquid(i.key) ? 'ml' : 'g') : /saft|drink|getränk|^milch|wein|bier/i.test(r[1]) ? 'ml' : 'g', n: nutOf(r.slice(2) as (number | null)[]), units: i?.units ?? [], source: 'bls', checked: true, allergens: i?.has, allergensKnown: !!i && !i.may.length, used: 0, last: 0 }
}
/** Treffer nach Nähe zum Suchwort. Fertige Gerichte stehen weiter hinten. */
export function searchBls(q: string, max = 24): Food[] {
  if (!bls) return []; const pick = (t: string) => { const w = t.split(/\s+/).filter(Boolean).map(x => x.replace(/(?<=.{4})(en|n|e)$/, '')); if (!w.length) return []
    return bls!.filter(x => w.every(y => x.n.includes(y))).map(x => ({ x, s: (x.n.startsWith(w[0]) ? 0 : 18) + x.n.length * 0.35 + (/^[XY]/.test(x.r[0]) ? 14 : 0) + (x.n.split(/[ ,/]/)[0].startsWith(w[0]) ? 0 : 6) })) }
  const seen = new Set<string>(); return [...pick(toGerman(q)), ...pick(q.toLowerCase().trim())].sort((a, b) => a.s - b.s).filter(y => !seen.has(y.x.r[0]) && seen.add(y.x.r[0])).slice(0, max).map(y => blsFood(y.x.r))
}

/* ---------- Open Food Facts ---------- */
interface OP { code?: string; product_name?: string; product_name_de?: string; generic_name_de?: string; brands?: string | string[]; quantity?: string; product_quantity_unit?: string; serving_size?: string; serving_quantity?: number | string; nutriments?: Record<string, number | string>; nutrition_data_per?: string; states_tags?: string[]; allergens_tags?: string[]; traces_tags?: string[]; countries_tags?: string[]; categories_tags?: string[]; no_nutrition_data?: string }
const F = 'code,product_name,product_name_de,generic_name_de,brands,quantity,product_quantity_unit,serving_size,serving_quantity,nutriments,nutrition_data_per,states_tags,allergens_tags,countries_tags,categories_tags'
const AL: Record<string, string> = { gluten: 'A', crustaceans: 'B', eggs: 'C', fish: 'D', peanuts: 'E', soybeans: 'F', milk: 'G', nuts: 'H', celery: 'L', mustard: 'M', 'sesame-seeds': 'N', 'sulphur-dioxide-and-sulphites': 'O', lupin: 'P', molluscs: 'R' }
const n1 = (v: unknown) => { const x = typeof v === 'string' ? parseFloat(v) : v; return typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.round(x * 100) / 100 : null }
export function fromOff(p: OP): Food | null {
  const name = (p.product_name_de || p.product_name || p.generic_name_de || '').trim(); if (!p.code || !name) return null; const m = p.nutriments ?? {}; const g = (k: string) => n1(m[`${k}_100g`])
  const kj = g('energy-kj') ?? g('energy'); const cap = (v: number | null) => (v != null && v > 100 ? null : v); const kcal = g('energy-kcal') ?? (kj != null ? Math.round(kj / 4.184) : null)
  const n: Nut = { kcal: kcal != null && kcal > 902 ? null : kcal, p: cap(g('proteins')), c: cap(g('carbohydrates')), f: cap(g('fat')), fib: cap(g('fiber')), sug: cap(g('sugars')), sat: cap(g('saturated-fat')), salt: cap(g('salt')) }
  const ml = p.product_quantity_unit === 'ml' || /\d\s*(ml|cl|l)\b/i.test(p.quantity ?? '') ; const sq = n1(p.serving_quantity); const units: FoodUnit[] = sq && sq > 0 && sq < 2000 ? [{ name: 'Portion', g: sq }] : []; const pack = /^\s*([\d.,]+)\s*(g|kg|ml|cl|l)\b/i.exec(p.quantity ?? ''); if (pack) { const q = parseFloat(pack[1].replace(',', '.')) * ({ g: 1, kg: 1000, ml: 1, cl: 10, l: 1000 }[pack[2].toLowerCase()] ?? 1); if (q > 0 && q < 5000) units.push({ name: 'Packung', g: q }) }
  const brand = (Array.isArray(p.brands) ? p.brands.join(', ') : p.brands ?? '').replace(/\bxx:/g, '').split(',')[0].trim(); const all = (p.allergens_tags ?? []).map(a => AL[a.replace(/^..:/, '')]).filter(Boolean)
  return { id: `off:${p.code}`, code: p.code, name, brand: brand || undefined, per: ml ? 'ml' : 'g', n, units, source: 'off', checked: !!p.states_tags?.includes('en:checked'), allergens: all, allergensKnown: false, used: 0, last: 0 }
}
/** Hinweise zur Güte der Angaben */
export function doubts(f: Pick<Food, 'n' | 'source' | 'checked'>): string[] {
  const o: string[] = []; const miss = (['kcal', 'p', 'c', 'f'] as const).filter(k => f.n[k] == null); if (miss.length) o.push('Unvollständig'); const { kcal, p, c, f: fat } = f.n
  if (!miss.length) { const m = p! * 4 + c! * 4 + fat! * 9; if (Math.abs(m - kcal!) > Math.max(25, kcal! * 0.25) || p! + c! + fat! > 105) o.push('Werte widersprüchlich') }
  if (f.source === 'off' && !f.checked) o.push('Ungeprüft'); return o
}
const offline = () => new Error(navigator.onLine === false ? 'Kein Internet. Gespeicherte Lebensmittel findest du trotzdem.' : 'Open Food Facts antwortet gerade nicht. Bitte später nochmal versuchen.')
const get = async (u: string, ms = 9000): Promise<unknown> => { const c = new AbortController(); const t = setTimeout(() => c.abort(), ms); try { const r = await fetch(u, { signal: c.signal, credentials: 'omit' }); if (r.status === 404) return null; if (!r.ok) throw new Error(String(r.status)); return await r.json() } finally { clearTimeout(t) } }

/** Prüfziffer für EAN-8, EAN-13 und UPC-A */
export function validCode(c: string): boolean { if (!/^(\d{8}|\d{12}|\d{13})$/.test(c)) return false; const d = [...c].map(Number); const k = d.pop()!; const s = d.reverse().reduce((n, x, i) => n + x * (i % 2 ? 1 : 3), 0); return (10 - (s % 10)) % 10 === k }
/** UPC-E auf UPC-A erweitern, UPC-A als EAN-13 schreiben */
export function normCode(raw: string, type?: string): string { let c = raw.replace(/\D/g, ''); if (/upc_?e/i.test(type ?? '') && c.length === 8) { const [s, a, b, d, e, f, x, k] = c; c = s + ('012'.includes(x) ? a + b + x + '0000' + d + e + f : x === '3' ? a + b + d + '00000' + e + f : x === '4' ? a + b + d + e + '00000' + f : a + b + d + e + f + '0000' + x) + k } return c.length === 12 ? `0${c}` : c }
export async function byBarcode(code: string): Promise<{ food: Food | null; from: 'own' | 'off' | null }> {
  const mine = await db.foods.where('code').equals(code).toArray(); const own = mine.find(f => f.source === 'own') ?? mine[0]; if (own) return { food: own, from: 'own' }
  try { const r = await get(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${F}`) as { product?: OP } | null; const f = r?.product ? fromOff({ ...r.product, code }) : null; return { food: f, from: f ? 'off' : null } } catch { throw offline() }
}
let lastAsk = 0; const memo = new Map<string, Food[]>()
/** Produktsuche. Höchstens alle sechs Sekunden eine Anfrage, wie Open Food Facts es verlangt. */
export async function searchOff(q: string, alive: () => boolean = () => true): Promise<Food[]> {
  const key = q.toLowerCase().trim(); const hit = memo.get(key); if (hit) return hit; const wait = lastAsk + 6200 - Date.now(); if (wait > 0) await new Promise(r => setTimeout(r, wait)); if (!alive()) return []; lastAsk = Date.now(); const e = encodeURIComponent(key.replace(/["():*?\\/]/g, ' '))
  const a = get(`https://search.openfoodfacts.org/search?q=${e}&langs=de&page_size=30&fields=${F}`).then(r => (r as { hits?: OP[] } | null)?.hits ?? []); const b = get(`https://world.openfoodfacts.org/cgi/search.pl?search_terms=${e}&search_simple=1&action=process&json=1&page_size=30&fields=${F}`, 7000).then(r => (r as { products?: OP[] } | null)?.products ?? [])
  const [x, y] = await Promise.allSettled([a, b]); if (x.status === 'rejected' && y.status === 'rejected') throw offline()
  const w = key.split(/\s+/); const seen = new Set<string>(); const l = [x, y].flatMap(r => (r.status === 'fulfilled' ? r.value : [])).map(p => ({ p, f: fromOff(p) })).filter(z => z.f && !seen.has(z.f.id) && seen.add(z.f.id))
    .map(z => { const t = `${z.f!.name} ${z.f!.brand ?? ''}`.toLowerCase(); const c = z.p.countries_tags ?? []; return { f: z.f!, s: w.filter(v => t.includes(v)).length * 3 + (c.includes('en:austria') ? 2.5 : c.includes('en:germany') ? 1.5 : 0) + (/^(90|91)/.test(z.f!.code ?? '') ? 1 : 0) - (doubts(z.f!).includes('Unvollständig') ? 3 : 0) } }).sort((m, n) => n.s - m.s).map(z => z.f).slice(0, 30)
  memo.set(key, l); return l
}
export const sameNut = (a: Nut, b: Nut) => KEYS.every(k => a[k] === b[k])
/** Alles für die Nutzung ohne Internet ablegen */
export async function keepFuel(images: string[] = []) { if (!('caches' in globalThis) || navigator.onLine === false) return; try { await loadBls(); await local('zxing_reader.wasm'); for (const k of images) await local(`img/${k}.webp`) } catch { /* beim nächsten Öffnen */ } }
