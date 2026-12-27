import Dexie, { type Table } from 'dexie'
import type { Activity, Award, Benchmark, BodyEntry, Break, Exercise, Food, FoodDay, FoodLog, Location, MealPlanSaved, Media, OwnRecipe, PantryItem, ShopItem, PercentTemplate, PlanEntry, Recurring, Row, Scan, Session, Settings, Template, Track, WarmupTemplate, WeekGoal } from './types'
import type { Cat, Move, System } from '../combat/model'
import type { Collection, CoverRow, Program, Run } from '../studio/model'
import { LIBRARY } from '../data/exercises'
import { ROUTINES } from '../data/moves'
import { pristine } from './merge'
import { DEFAULT_SETTINGS, LOCATIONS, TEMPLATES, WARMUPS } from '../data/templates'

export const SCHEMA = 1
export interface Tombstone { id: string; tbl: string; row: string; at: number }

class RoekDB extends Dexie {
  settings!: Table<Settings, string>
  exercises!: Table<Exercise, string>
  templates!: Table<Template, string>
  warmups!: Table<WarmupTemplate, string>
  percents!: Table<PercentTemplate, string>
  sessions!: Table<Session, string>
  activities!: Table<Activity, string>
  tracks!: Table<Track, string>
  plan!: Table<PlanEntry, string>
  recurring!: Table<Recurring, string>
  weekGoals!: Table<WeekGoal, string>
  breaks!: Table<Break, string>
  benchmarks!: Table<Benchmark, string>
  awards!: Table<Award, string>
  body!: Table<BodyEntry, string>
  locations!: Table<Location, string>
  scans!: Table<Scan, string>
  media!: Table<Media, string>
  foods!: Table<Food, string>
  foodlog!: Table<FoodLog, string>
  fooddays!: Table<FoodDay, string>
  recipes!: Table<OwnRecipe, string>
  pantry!: Table<PantryItem, string>
  shopping!: Table<ShopItem, string>
  mealplans!: Table<MealPlanSaved, string>
  programs!: Table<Program, string>
  covers!: Table<CoverRow, string>
  collections!: Table<Collection, string>
  runs!: Table<Run, string>
  moves!: Table<Move, string>
  movecats!: Table<Cat, string>
  systems!: Table<System, string>
  tombstones!: Table<Tombstone, string>
  meta!: Table<{ id: string; value: unknown }, string>
  constructor() {
    super(import.meta.env.VITE_DEMO === '1' ? 'roek-demo' : 'roek')  // Demo und App liegen auf derselben Adresse
    // Weitere Schemaänderungen als version(2).stores(…).upgrade(…) anhängen, nie diese Zeile ändern.
    this.version(1).stores({
      settings: 'id', exercises: 'id, primary, equipment', templates: 'id, order', warmups: 'id', percents: 'id',
      sessions: 'id, status, startedAt, templateId', activities: 'id, startedAt, sport, day, externalId', tracks: 'id',
      plan: 'id, date, recurringId', recurring: 'id', weekGoals: 'id', breaks: 'id', benchmarks: 'id', awards: 'id, &key',
      body: 'id, key, date', locations: 'id', scans: 'id, createdAt', media: 'id', tombstones: 'id, at', meta: 'id',
    })
    // RØK FUEL: nur neue Tabellen, bestehende Daten bleiben unberührt
    this.version(2).stores({ foods: 'id, code, last', foodlog: 'id, day, ref', fooddays: 'id', recipes: 'id', pantry: 'id', shopping: 'id', mealplans: 'id' })
    // RØK STUDIO: ebenfalls nur neue Tabellen
    this.version(3).stores({ programs: 'id, created', covers: 'id', collections: 'id', runs: 'id, status' })
    // RØK COMBAT
    this.version(4).stores({ moves: 'id', movecats: 'id', systems: 'id' })
  }
}
export const db = new RoekDB()

/** Tabellen, die in Backup und Synchronisierung enthalten sind */
export const SYNC_TABLES = ['settings', 'exercises', 'templates', 'warmups', 'percents', 'sessions', 'activities', 'tracks', 'plan', 'recurring', 'weekGoals', 'breaks', 'benchmarks', 'awards', 'body', 'locations', 'scans', 'foods', 'foodlog', 'fooddays', 'recipes', 'pantry', 'shopping', 'mealplans', 'programs', 'covers', 'collections', 'runs', 'moves', 'movecats', 'systems'] as const
/** Tabellen von RØK COMBAT, getrennt löschbar */
export const COMBAT_TABLES = ['moves', 'movecats', 'systems'] as const
/** Tabellen von RØK STUDIO, getrennt löschbar */
export const STUDIO_TABLES = ['programs', 'covers', 'collections', 'runs'] as const
/** Tabellen von RØK FUEL, getrennt löschbar */
export const FUEL_TABLES = ['foods', 'foodlog', 'fooddays', 'recipes', 'pantry', 'shopping', 'mealplans'] as const
export type SyncTable = (typeof SYNC_TABLES)[number]

/** Strava erlaubt nur eine kurzlebige Kopie auf dem Gerät. Cloud, Sicherung und Tabellenexport bleiben frei davon. */
export const restricted = (tbl: string, r: { id: string; source?: string }) => (tbl === 'activities' && r.source === 'strava') || (tbl === 'tracks' && r.id.startsWith('strava:'))

let remote = 0
/** Schreibzugriffe aus Cloud oder Backup behalten ihren ursprünglichen Zeitstempel */
export async function asRemote<T>(fn: () => Promise<T>): Promise<T> { remote++; try { return await fn() } finally { remote-- } }
for (const t of SYNC_TABLES) {
  const tb = db.table(t)
  tb.hook('creating', (_pk, obj: Row) => { if (!remote) obj.updatedAt = Date.now() })
  tb.hook('updating', () => (remote ? undefined : { updatedAt: Date.now() }))
}

/** Löschen mit Vermerk, damit die Synchronisierung den Eintrag nicht zurückholt. Liefert eine Rückgängig-Funktion. */
export async function remove(tbl: SyncTable, id: string): Promise<() => Promise<void>> {
  const t = db.table(tbl); const old = await t.get(id)
  await db.transaction('rw', t, db.tombstones, async () => {
    await t.delete(id); await db.tombstones.put({ id: `${tbl}:${id}`, tbl, row: id, at: Date.now() })
  })
  return async () => { if (old) await db.transaction('rw', t, db.tombstones, async () => { await t.put(old); await db.tombstones.delete(`${tbl}:${id}`) }) }
}

/** Mitgelieferte Daten tragen den Zeitstempel 1. So kann eine frische Installation beim Abgleich nie eigene Änderungen überholen. */
const stock = <T extends Row>(l: T[]) => structuredClone(l).map(r => ({ ...r, updatedAt: 1 }))
/** Erstbefüllung und Ergänzung der Bibliothek bei App-Updates. Eigene Einstellungen je Übung bleiben erhalten. */
export async function seed() {
  await asRemote(() => db.transaction('rw', [db.settings, db.exercises, db.templates, db.warmups, db.locations, db.meta], async () => {
    const s = await db.settings.get('main')
    if (!s) await db.settings.put({ ...DEFAULT_SETTINGS, updatedAt: 1 })
    else {
      // Frühere Cloud-Erkennung: Auswahl und Zustimmung entfernen
      const alt = s as unknown as Record<string, unknown>; const had = 'visionConsent' in alt || alt.ocrEngine === 'vision'; delete alt.visionConsent; if (alt.ocrEngine === 'vision') alt.ocrEngine = 'tesseract'
      const merged = { ...DEFAULT_SETTINGS, ...s, appearance: { ...DEFAULT_SETTINGS.appearance, ...s.appearance }, rest: { ...DEFAULT_SETTINGS.rest, ...s.rest } }
      if (had || Object.keys(merged).length !== Object.keys(s).length) await db.settings.put(merged)
    }
    const have = new Set(await db.exercises.toCollection().primaryKeys())
    const miss = LIBRARY.filter(e => !have.has(e.id))
    if (miss.length) await db.exercises.bulkPut(stock(miss))
    if (!(await db.meta.get('seeded'))) {
      await db.templates.bulkPut(stock(TEMPLATES)); await db.warmups.bulkPut(stock(WARMUPS)); await db.locations.bulkPut(stock(LOCATIONS))
      await db.meta.put({ id: 'seeded', value: Date.now() })
    }
    if (!(await db.meta.get('routines'))) {
      const got = new Set(await db.templates.toCollection().primaryKeys()); const l = ROUTINES.filter(r => !got.has(r.id)); if (l.length) await db.templates.bulkAdd(stock(l))
      await db.meta.put({ id: 'routines', value: Date.now() })
    }
    // Ältere Installationen: Unverändertes nachträglich als mitgeliefert kennzeichnen
    if (!(await db.meta.get('stamped'))) {
      for (const t of ['settings', 'exercises', 'templates', 'warmups', 'locations']) { const tb = db.table(t); const l = (await tb.toArray()).filter(r => r.updatedAt !== 1 && pristine(t, r)); if (l.length) await tb.bulkPut(l.map(r => ({ ...r, updatedAt: 1 }))) }
      await db.meta.put({ id: 'stamped', value: Date.now() })
    }
  }))
}
// Eigene Schlüssel: Auf derselben Adresse können andere Seiten liegen, deren Daten bleiben unberührt
const SPACE = import.meta.env.VITE_DEMO === '1' ? 'roek-demo' : 'roek'
export const MIRROR = `${SPACE}-live`
export const AUTH = `${SPACE}-auth`
export const START = `${SPACE}-start`
export async function wipe() { await db.delete(); try { for (const k of Object.keys(localStorage)) if (k === MIRROR || k === START || k.startsWith(AUTH)) localStorage.removeItem(k) } catch { /* nicht verfügbar */ } await db.open(); await seed() }
/** Browser bitten, die Daten nicht automatisch zu verwerfen */
export async function persistStorage(): Promise<boolean> { try { return (await navigator.storage?.persist?.()) ?? false } catch { return false } }
export const patchSettings = (p: Partial<Settings>) => db.settings.update('main', p as never)
/** Adresse zum Anzeigen, vom Aufrufer wieder freizugeben */
export const mediaUrl = (m: Media) => URL.createObjectURL(new Blob([m.blob], { type: 'image/jpeg' }))
