import type { BodyEntry } from './types'
import { db, remove } from './db'

/* Tageswerte aus mehreren Geräten. Je Tag und Messgröße gilt genau ein Wert, die übrigen bleiben als Vergleich erhalten.
   Reihenfolge: eigene Korrektur, Garmin, Apple Health, RØK Band. */
export type Src = 'own' | 'garmin' | 'apple' | 'band'
export const NAMES: Record<string, string> = { own: 'Von dir korrigiert', garmin: 'Garmin', apple: 'Apple Health', band: 'RØK Band' }
const ORDER: Src[] = ['own', 'garmin', 'apple', 'band']
export function choose(key: string, all: Partial<Record<string, number>>): { src: string; value: number } | null {
  const l = ORDER.filter(s => all[s] != null); if (!l.length) return null; let s: string = l[0]
  // Lag die Uhr den halben Tag am Tisch, stimmt eher die andere Quelle
  if (s !== 'own' && (key === 'steps' || key === 'kcal')) for (const o of l) if (all[o]! > all[s]! * 2 && all[o]! > (key === 'steps' ? 1500 : 150)) s = o
  return { src: s, value: all[s]! }
}
export const allOf = (b: BodyEntry | undefined): Partial<Record<string, number>> => (b ? { ...(b.src ? { [b.src]: b.value } : {}), ...b.all } : {})
export function mergeEntry(old: BodyEntry | undefined, v: { key: string; date: string; value: number }, src: Src): BodyEntry {
  const all = { ...allOf(old), [src]: v.value }; const c = choose(v.key, all)!; const id = `${v.key}:${v.date}`; const many = Object.keys(all).length > 1; return { ...old, id, key: v.key, date: v.date, value: c.value, src: c.src, all: many ? (all as Record<string, number>) : undefined }
}
/** Werte eines Geräts übernehmen. Unveränderte Einträge werden nicht neu geschrieben, damit der Abgleich ruhig bleibt. */
export async function putBody(l: { key: string; date: string; value: number }[], src: Src): Promise<number> {
  const v = l.filter(x => Number.isFinite(x.value)); if (!v.length) return 0; const old = await db.body.bulkGet(v.map(x => `${x.key}:${x.date}`)); const put = v.map((x, i) => mergeEntry(old[i], x, src)).filter((x, i) => { const o = old[i]; return !o || o.value !== x.value || o.src !== x.src || JSON.stringify(allOf(o)) !== JSON.stringify(allOf(x)) }); if (put.length) await db.body.bulkPut(put); return put.length
}
/** Eigene Korrektur setzen oder mit null zurücknehmen */
export async function correct(key: string, date: string, value: number | null) {
  const id = `${key}:${date}`; const o = await db.body.get(id); if (value != null) return void (await db.body.put(mergeEntry(o, { key, date, value }, 'own')))
  if (!o) return; const all = allOf(o); delete all.own; const c = choose(key, all); if (c) await db.body.put({ ...o, value: c.value, src: c.src, all: Object.keys(all).length > 1 ? (all as Record<string, number>) : undefined }); else await remove('body', id)
}
/** Alle Werte einer Quelle entfernen. Tage mit einer zweiten Quelle behalten deren Wert. */
export async function dropSource(src: Src) { for (const b of await db.body.toArray()) { const all = allOf(b); if (all[src] == null) continue; delete all[src]; const c = choose(b.key, all); if (c) await db.body.put({ ...b, value: c.value, src: c.src, all: Object.keys(all).length > 1 ? (all as Record<string, number>) : undefined }); else await remove('body', b.id) } }
