import { LIBRARY } from '../data/exercises'
import { ROUTINES } from '../data/moves'
import { DEFAULT_SETTINGS, LOCATIONS, TEMPLATES, WARMUPS } from '../data/templates'
import type { OwnMove, Row } from './types'

/* Regeln, mit denen sich zwei Datenbestände ergänzen, statt sich zu überschreiben */
type R = Row & Record<string, unknown>
const list = (l: unknown) => new Map((l as R[]).map(r => [r.id, r]))
const SEEDS: Record<string, Map<string, R>> = { settings: list([DEFAULT_SETTINGS]), exercises: list(LIBRARY), templates: list([...TEMPLATES, ...ROUTINES]), warmups: list(WARMUPS), locations: list(LOCATIONS) }
export const seedOf = (tbl: string, id: string) => SEEDS[tbl]?.get(id)
const LOCAL = new Set(['updatedAt', 'supabaseUrl', 'supabaseKey'])
/** Vergleichbare Form: Reihenfolge und leere Angaben spielen keine Rolle */
const plain = (v: unknown): unknown => (Array.isArray(v) ? v.map(plain) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, x]) => x != null).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, plain(x)])) : v ?? null)
export const same = (a: unknown, b: unknown) => JSON.stringify(plain(a)) === JSON.stringify(plain(b))
export const sameRow = (a: R, b: R) => { const f = (r: R) => Object.fromEntries(Object.entries(r).filter(([k]) => !LOCAL.has(k))); return same(f(a), f(b)) }
/** Entspricht genau dem Auslieferungszustand, also nichts Eigenes */
export const pristine = (tbl: string, r: R) => { const s = seedOf(tbl, r.id); return !!s && sameRow(r, s) }

/** Eigene Übungen beider Geräte vereinen. Je Übung gewinnt die jüngere Änderung, auch beim Löschen. */
export function mergeMoves(a: OwnMove[] = [], b: OwnMove[] = []): OwnMove[] {
  const m = new Map(a.map(x => [x.id, x])); for (const x of b) { const o = m.get(x.id); if (!o || (x.at ?? 0) > (o.at ?? 0)) m.set(x.id, x) } return [...m.values()]
}
const dict = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
/** Feld für Feld: Was nur auf einer Seite geändert wurde, bleibt. Haben beide Seiten geändert, zählt die bevorzugte. */
export function mergeRow(tbl: string, mine: R, cloud: R, preferCloud: boolean): R {
  const s = seedOf(tbl, mine.id) ?? {} as R; const out: R = { id: mine.id }
  for (const k of new Set([...Object.keys(mine), ...Object.keys(cloud)])) {
    const a = mine[k]; const b = cloud[k]
    out[k] = k === 'moves' ? mergeMoves(a as OwnMove[], b as OwnMove[]) : k === 'units' || k === 'setup' && dict(a) && dict(b) ? { ...(preferCloud ? a : b) as object, ...(preferCloud ? b : a) as object }
      : same(a, b) || same(b, s[k]) || b === undefined ? a : same(a, s[k]) || a === undefined ? b : preferCloud ? b : a
  }
  return out
}
/** Diese Tabellen bestehen aus Einstellungen und werden feldweise ergänzt */
export const FIELDWISE = new Set(['settings', 'exercises', 'locations', 'warmups', 'percents'])
