import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import type { Food, FoodDay, FoodLog, FuelCfg, FuelGoal, MealPlanSaved, Nut, OwnRecipe, PantryItem, Settings, ShopItem } from '../lib/types'
import { db, FUEL_TABLES, patchSettings, remove, type SyncTable } from '../lib/db'
import { addDays, dayKey, uid } from '../lib/format'
import { useData, type Data } from '../lib/data'
import { flag } from '../lib/remote'
import { may } from '../lib/consent'
import { download, toCsv } from '../lib/backup'
import { expectedDuration } from '../lib/stats'
import { activityBurn, burnIndex, dayBurn, energyCfg, personOf, strengthBurn, unique, type DayBurn } from '../lib/energy'
import { fuelOf, goalOn, grams, KEYS, NONE, sum, total, trainsOn } from './core'
import { fromOwn, INGS, LIB, LIBMAP, type Recipe } from './recipes'
import type { Train } from './planner'

export const fuelOn = (s: Settings) => !!s.ext.fuel && flag('fuel')
export const part = (s: Settings, k: keyof FuelCfg['parts']) => fuelOn(s) && !!s.fuel?.at && fuelOf(s.fuel).parts[k] && (k !== 'after' || may('food'))
export const setFuel = async (p: Partial<FuelCfg> | ((c: FuelCfg) => Partial<FuelCfg>)) => { const s = await db.settings.get('main'); const c = fuelOf(s?.fuel); return patchSettings({ fuel: { ...c, ...(typeof p === 'function' ? p(c) : p) } }) }
export function useFuel() { const d = useData(); const cfg = useMemo(() => fuelOf(d.settings.fuel), [d.settings.fuel]); return { d, cfg } }

const EMPTY: FoodLog[] = []
export function useDay(day: string) {
  const log = useLiveQuery(() => db.foodlog.where('day').equals(day).toArray(), [day]); const row = useLiveQuery(() => db.fooddays.get(day), [day]); const l = useMemo(() => (log ? [...log].sort((a, b) => a.order - b.order || a.at - b.at) : EMPTY), [log])
  return { ready: !!log, log: l, row: row as FoodDay | undefined }
}
export const useRange = (from: string, to: string) => useLiveQuery(() => db.foodlog.where('day').between(from, to, true, true).toArray(), [from, to])
export const eatenSum = (l: FoodLog[]) => sum(l.filter(e => !e.plan && e.kind !== 'free').map(total))
export const energyOn = (s: Settings) => energyCfg(s).on && flag('energy')
type Goaled = Pick<Data, 'plan' | 'sessions' | 'activities' | 'settings' | 'body' | 'bodyWeight'>
/** Verbrauch durch Training an einem Tag. Für geplante Tage zählt die letzte Einheit mit derselben Vorlage. */
export function trainBurn(day: string, d: Goaled, today = dayKey()): number {
  const p = personOf(d.settings, d.body, d.bodyWeight); const S = d.sessions.filter(s => dayKey(s.startedAt) === day); const done = S.reduce((n, s) => n + ((s.energy ?? strengthBurn(s, p))?.kcal ?? 0), 0) + unique(S, d.activities.filter(a => a.day === day)).reduce((n, a) => n + (activityBurn(a, p)?.kcal ?? 0), 0)
  if (done || day < today) return done; const e = d.plan.filter(x => x.date === day && !x.rest && !x.skipped && x.templateId).map(x => d.sessions.filter(s => s.templateId === x.templateId).sort((a, b) => b.startedAt - a.startedAt)[0]).filter(x => !!x); return e.reduce((n, s) => n + ((s.energy ?? strengthBurn(s, p))?.kcal ?? 0), 0)
}
/** Auf Wunsch steigt das Ziel um den Verbrauch im Training. Es sinkt dadurch nie. */
export function goalFor(c: FuelCfg, day: string, d: Goaled): FuelGoal {
  const g = goalOn(c, day, trainsOn(day, d)); if (!c.burn || g.kcal == null || !energyOn(d.settings)) return g; const add = Math.round(Math.min(1000, trainBurn(day, d)) / 10) * 10; return add ? { ...g, kcal: g.kcal + add, c: g.c == null ? null : g.c + Math.round(add / 4) } : g
}
/** Verbrauch eines ganzen Tages, sofern Kalorienverbrauch eingeschaltet ist */
export const burnOf = (day: string, d: Data): DayBurn | null => (energyOn(d.settings) ? dayBurn(day, burnIndex(d), personOf(d.settings, d.body, d.bodyWeight)) : null)

/* ---------- Einträge ---------- */
export const patchDay = async (day: string, p: Partial<FoodDay>) => { const o = await db.fooddays.get(day); await db.fooddays.put({ water: 0, ...o, ...p, id: day }) }
export const makeEntry = (o: Partial<FoodLog> & Pick<FoodLog, 'day' | 'meal' | 'kind' | 'name'>): FoodLog => ({ id: uid(), order: Date.now(), amount: 1, unit: 'Portion', g: null, b: NONE, bg: null, at: Date.now(), ...o })
export const foodEntry = (f: Food, day: string, meal: string, amount: number, unit: string, plan = day > dayKey()): FoodLog => makeEntry({ day, meal, kind: 'food', name: f.name, brand: f.brand, ref: f.id, amount, unit, g: grams(amount, unit, f.units), per: f.per, b: f.n, bg: 100, units: f.units, plan })
export const recipeEntry = (r: Recipe, day: string, meal: string, portions: number, plan = day > dayKey()): FoodLog => makeEntry({ day, meal, kind: 'recipe', name: r.name, ref: r.id, amount: portions, unit: 'Portion', g: r.g * portions, per: 'g', b: r.n, bg: r.g, units: [{ name: 'Portion', g: r.g }], plan })
export async function addEntries(l: FoodLog[]) { await db.foodlog.bulkAdd(l); return async () => { for (const e of l) await remove('foodlog', e.id) } }
/** Lebensmittel merken, damit es beim nächsten Mal oben steht und offline da ist */
export async function noteFood(f: Food, amount?: number, unit?: string) { const o = await db.foods.get(f.id); await db.foods.put({ ...f, ...o, ...(o && o.source !== 'off' ? {} : { n: o?.checked && o.source === 'off' ? o.n : f.n }), used: (o?.used ?? 0) + (amount == null ? 0 : 1), last: amount == null ? o?.last ?? 0 : Date.now(), lastUse: amount == null ? o?.lastUse ?? null : { amount, unit: unit ?? f.per } }) }
export async function drop(l: { id: string }[], tbl: SyncTable = 'foodlog') { const u: (() => Promise<void>)[] = []; for (const e of l) u.push(await remove(tbl, e.id)); return async () => { for (const f of u) await f() } }
export const copies = (l: FoodLog[], day: string, meal?: string, plan = day > dayKey()): FoodLog[] => l.map((e, i) => ({ ...e, id: uid(), day, meal: meal ?? e.meal, order: Date.now() + i, at: Date.now(), plan, fix: false, auto: false }))
export async function changeAmount(e: FoodLog, amount: number, unit: string) { const g = e.kind === 'quick' ? null : grams(amount, unit, e.units); if (e.kind !== 'quick' && g == null) return; await db.foodlog.update(e.id, { amount, unit, g }) }

/* ---------- Rezepte ---------- */
export function useRecipes() {
  const own = useLiveQuery(() => db.recipes.toArray()); return useMemo(() => { const o = (own ?? []).filter(x => x.kind !== 'meal').map(fromOwn); return { ready: !!own, own: own ?? [], ownR: o, all: [...o, ...LIB], map: new Map<string, Recipe>([...LIBMAP, ...o.map(r => [r.id, r] as [string, Recipe])]) } }, [own])
}
export const toggleFav = (id: string) => setFuel(c => ({ fav: c.fav.includes(id) ? c.fav.filter(x => x !== id) : [...c.fav, id] }))
export const toggleHide = (id: string) => setFuel(c => ({ hide: c.hide.includes(id) ? c.hide.filter(x => x !== id) : [...c.hide, id] }))

/* ---------- Vorrat ---------- */
export const usePantry = () => useLiveQuery(() => db.pantry.toArray()) as PantryItem[] | undefined
export const keysOf = (l: PantryItem[] | undefined) => new Set((l ?? []).map(p => p.key).filter(Boolean) as string[])
/** Zutatenschlüssel zu einem freien Namen, damit Vorrat und Rezepte zusammenfinden */
export function keyFor(name: string): string | null {
  const n = name.toLowerCase().trim(); if (n.length < 2) return null; let best: string | null = null; let s = 0
  for (const i of INGS.values()) { const x = i.name.toLowerCase(); const h = x.split(/[ ,]/)[0]; const v = x === n ? 9 : i.key === n || (i.key === 'ei' && n === 'eier') ? 8.5 : h === n ? 8 : n.includes(h) && h.length > 3 ? 4 + h.length / 30 : x.startsWith(n) && n.length > 3 ? 3 : 0; if (v > s) { s = v; best = i.key } }
  return best
}

/* ---------- Einkaufsliste ---------- */
export interface Need { id: string; name: string; key: string | null; g: number | null; per: 'g' | 'ml'; aisle: string; text?: string }
/** Zutaten offener, geplanter Mahlzeiten zusammenrechnen und den Vorrat abziehen */
export function needs(log: FoodLog[], map: Map<string, Recipe>, pantry: PantryItem[], persons = 1): Need[] {
  const m = new Map<string, Need>(); const spice = new Set<string>(); const add = (k: string | null, name: string, g: number, per: 'g' | 'ml', aisle: string) => { const id = `auto:${k ?? name.toLowerCase()}:${per}`; const o = m.get(id); if (o) o.g = (o.g ?? 0) + g; else m.set(id, { id, name, key: k, g, per, aisle }) }
  for (const e of log) { if (!e.plan) continue
    if (e.kind === 'recipe' && e.ref) { const r = map.get(e.ref); if (!r) continue; const n = (e.g != null && r.g ? e.g / r.g : e.amount) + persons - 1; for (const i of r.ings) { if (i.key === 'wasser') continue; if (i.g == null) spice.add(i.name); else add(i.key, i.name, (i.g * n) / r.portions, i.per, i.aisle) } }
    else if (e.kind === 'food' && e.g) { const i = e.ref?.startsWith('bls:') ? [...INGS.values()].find(x => `bls:${x.code}` === e.ref) : undefined; add(i?.key ?? null, i?.name ?? e.name, e.g * persons, e.per ?? 'g', i?.aisle ?? 'S') } }
  const have = new Set(pantry.map(p => p.name.toLowerCase())); for (const p of pantry) { const id = `auto:${p.key ?? p.name.toLowerCase()}:${p.per}`; const o = m.get(id); if (!o) continue; if (p.g == null) m.delete(id); else { o.g = (o.g ?? 0) - p.g; if (o.g <= 0.5) m.delete(id) } }
  const out = [...m.values()]; const s = [...spice].filter(x => !have.has(x.toLowerCase())).sort(); if (s.length) out.push({ id: 'auto:gewuerze', name: 'Gewürze und Kräuter', key: null, g: null, per: 'g', aisle: 'S', text: s.join(', ') }); return out
}
/** Liste aus dem Plan auffrischen. Abgehaktes, Eigenes und von Hand Geändertes bleibt. */
export async function refreshShopping(l: Need[]) {
  const old = await db.shopping.toArray(); const ids = new Set(l.map(n => n.id)); const by = new Map(old.map(x => [x.id, x]))
  for (const o of old) if (o.auto && !o.own && !ids.has(o.id)) await remove('shopping', o.id)
  for (const n of l) { const o = by.get(n.id); if (o?.own) continue; const more = o && n.g != null && o.g != null && n.g > o.g * 1.02; if (o && o.g === n.g && o.text === n.text) continue; await db.tombstones.delete(`shopping:${n.id}`); await db.shopping.put({ ...n, done: o && !more ? o.done : false, auto: true, at: o?.at ?? Date.now() }) }
}
export const useShopping = () => useLiveQuery(() => db.shopping.toArray()) as ShopItem[] | undefined

/* ---------- Training ---------- */
/** Geplante und erledigte Einheiten eines Tages mit Beginn und Dauer */
export function trainOf(day: string, d: Data, cfg: FuelCfg, startAt?: string | null): Train[] {
  const out: Train[] = []; const hh = (t: number) => { const x = new Date(t); return `${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}` }
  const S = d.sessions.filter(s => dayKey(s.startedAt) === day); const A = d.activities.filter(a => a.day === day && !a.maybe); S.forEach(s => out.push({ start: hh(s.startedAt), min: Math.round(s.duration / 60), kind: 's', name: s.name })); A.forEach(a => out.push({ start: hh(a.startedAt), min: Math.round(a.duration / 60), kind: 'e', name: a.name }))
  let t = startAt ?? cfg.trainAt; for (const p of d.plan.filter(p => p.date === day && !p.rest && !p.sessionId && !p.activityId).sort((a, b) => a.order - b.order)) { if (day < dayKey()) continue; const tpl = d.templates.find(x => x.id === p.templateId) ?? d.routine(p.templateId); const min = Math.round((p.endurance?.min ? p.endurance.min * 60 : tpl ? expectedDuration(tpl, d.sessions, d.activities, d.settings).sec : 3600) / 60) || 60
    out.push({ start: t, min, kind: p.sport === 'strength' ? 's' : 'e', name: p.name }); const x = Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) + min + 15; t = `${String(Math.min(23, Math.floor(x / 60))).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}` }
  return out
}
/** Kennung der Trainings eines Tages, um Änderungen nach dem Planen zu erkennen */
export const trainKey = (l: Train[]) => l.map(t => `${t.start}/${t.kind}/${Math.round(t.min / 15)}`).join('|')
/** Aktivitätskalorien, je Einheit nur einmal, auch wenn Garmin und Strava dieselbe liefern */
export function burned(day: string, d: Data): { kcal: number; from: string[] } | null {
  const seen: { a: number; e: number }[] = []; let k = 0; const from = new Set<string>()
  for (const s of d.sessions) if (dayKey(s.startedAt) === day && s.watch?.kcal) { k += s.watch.kcal; from.add('Garmin'); seen.push({ a: s.startedAt, e: s.startedAt + s.duration * 1000 }) }
  const RANK: Record<string, number> = { garmin: 0, apple: 1, file: 2, strava: 3 }
  for (const a of [...d.activities].filter(a => a.day === day && a.kcal).sort((x, y) => (RANK[x.source] ?? 5) - (RANK[y.source] ?? 5))) { const e = a.startedAt + a.duration * 1000; if (seen.some(x => Math.min(x.e, e) - Math.max(x.a, a.startedAt) > 0.5 * Math.min(x.e - x.a, e - a.startedAt))) continue; seen.push({ a: a.startedAt, e }); k += a.kcal!; from.add(a.source === 'garmin' ? 'Garmin' : a.source === 'strava' ? 'Strava' : a.source === 'apple' ? 'Apple Health' : 'Eigene Eingabe') }
  return k ? { kcal: Math.round(k), from: [...from] } : null
}

/* ---------- Export und Löschen ---------- */
export async function exportFuel(kind: 'json' | 'csv') {
  const t = dayKey(); if (kind === 'json') { const o: Record<string, unknown> = {}; for (const x of FUEL_TABLES) o[x] = await db.table(x).toArray(); const s = await db.settings.get('main'); return download(`roek-fuel-${t}.json`, JSON.stringify({ app: 'roek-fuel', createdAt: new Date().toISOString(), settings: s?.fuel ?? null, tables: o }, null, 1), 'application/json') }
  const cfg = fuelOf((await db.settings.get('main'))?.fuel); const name = new Map(cfg.meals.map(m => [m.id, m.name])); const l = (await db.foodlog.toArray()).sort((a, b) => a.day.localeCompare(b.day) || a.order - b.order); const r = (v: number | null) => (v == null ? '' : Math.round(v * 10) / 10)
  return download(`roek-fuel-${t}.csv`, toCsv(['Datum', 'Mahlzeit', 'Eintrag', 'Marke', 'Menge', 'Einheit', 'Gramm', 'Status', 'kcal', 'Protein g', 'Kohlenhydrate g', 'Fett g', 'Ballaststoffe g', 'Zucker g', 'Gesättigt g', 'Salz g'], l.map(e => { const n: Nut = total(e); return [e.day, name.get(e.meal) ?? e.meal, e.name, e.brand ?? '', e.amount, e.unit, e.g ?? '', e.plan ? 'geplant' : 'gegessen', ...KEYS.map(k => r(n[k]))] })), 'text/csv')
}
/** Endgültig löschen, auch in der Cloud. Trainings und alles andere bleiben unberührt. */
export async function wipeFuel() {
  const now = Date.now(); const pics = (await db.recipes.toArray()).map(r => r.photo).filter(Boolean) as string[]
  await db.transaction('rw', [...FUEL_TABLES.map(t => db.table(t)), db.tombstones, db.media, db.settings, db.meta], async () => {
    for (const t of FUEL_TABLES) { const ids = await db.table(t).toCollection().primaryKeys() as string[]; await db.tombstones.bulkPut(ids.map(id => ({ id: `${t}:${id}`, tbl: t, row: id, at: now }))); await db.table(t).clear() }
    await db.media.bulkDelete(pics); const s = await db.settings.get('main'); await db.settings.update('main', { fuel: null, ext: { ...s!.ext, fuel: false } }); await db.meta.bulkDelete(['fuel:shown', 'fuel:plan', 'fuel:cook'])
  }); if ('caches' in globalThis) await caches.delete('roek-fuel').catch(() => {})
}
/** Zuletzt vorgeschlagene Rezepte, damit sich nichts ständig wiederholt */
export const shownList = async () => ((await db.meta.get('fuel:shown'))?.value as string[] | undefined) ?? []
export const markShown = async (ids: string[]) => { const l = await shownList(); await db.meta.put({ id: 'fuel:shown', value: [...ids, ...l.filter(x => !ids.includes(x))].slice(0, 40) }) }
export const savePlan = (name: string, days: FoodLog[][]) => db.mealplans.add({ id: uid(), name, at: Date.now(), days: days.map(l => l.map(({ meal, kind, ref, name: n, amount, unit, g, b, bg }) => ({ meal, kind, ref, name: n, amount, unit, g, b, bg }))) } satisfies MealPlanSaved)
/** Gespeicherten Plan einsetzen. Fixierte und eingetragene Mahlzeiten bleiben, wie sie sind. */
export async function applyPlan(p: MealPlanSaved, from: string) { const add: FoodLog[] = []; const gone: FoodLog[] = []
  for (const [i, l] of p.days.entries()) { const day = addDays(from, i); if (day < dayKey()) continue; const have = await db.foodlog.where('day').equals(day).toArray(); const lock = new Set(have.filter(e => !e.plan || e.fix || e.kind === 'free').map(e => e.meal)); gone.push(...have.filter(e => e.plan && !e.fix && e.kind !== 'free' && l.some(x => x.meal === e.meal))); l.filter(x => !lock.has(x.meal)).forEach((x, k) => add.push(makeEntry({ ...x, day, order: Date.now() + k, plan: true }))) }
  const back = await drop(gone); await db.foodlog.bulkAdd(add); return { n: add.length, undo: async () => { await drop(add); await back() } } }
export type { OwnRecipe }
