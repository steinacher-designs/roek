import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import type { Settings } from '../lib/types'
import { COMBAT_TABLES, db, patchSettings, remove } from '../lib/db'
import { useData } from '../lib/data'
import { ask, flag } from '../lib/remote'
import { download } from '../lib/backup'
import { dayKey, uid } from '../lib/format'
import { BASE, catRows, JUDO, readUrl, type Cat, type CombatCfg, type Move, type Sport, type Video } from './model'

export const combatOn = (s: Settings) => !!s.ext.combat && flag('combat')
export const setCfg = async (p: Partial<CombatCfg>) => { const s = await db.settings.get('main'); return patchSettings({ combat: { at: 0, ...s?.combat, ...p } }) }
export function useCombat() {
  const d = useData(); const r = useLiveQuery(async () => ({ moves: await db.moves.toArray(), cats: await db.movecats.toArray(), systems: await db.systems.toArray() }))
  return useMemo(() => { const cats = [...(r?.cats ?? [])].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'de')); return { d, ready: !!r, moves: r?.moves ?? [], cats, tops: cats.filter(c => !c.parent || !cats.some(x => x.id === c.parent)), cat: new Map(cats.map(c => [c.id, c])), systems: [...(r?.systems ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'de')) } }, [d, r])
}
export type Combat = ReturnType<typeof useCombat>
/** Kategorien einmal beim Einrichten anlegen. Gelöschte kommen dadurch nicht zurück. */
export async function setup(sport: Sport | 'all') { const l = [...(sport === 'judo' ? [] : BASE), ...(sport === 'bjj' ? [] : JUDO), ...(sport === 'judo' ? BASE.filter(b => b[0] !== 'Guard' && b[0] !== 'Guard Passes') : [])]; await addBase(l); await setCfg({ at: Date.now(), sport: sport === 'all' ? null : sport }) }
export async function addBase(l: typeof BASE) { const have = new Set((await db.movecats.toArray()).map(c => c.id)); const from = have.size; await db.movecats.bulkPut(catRows(l, from).filter(c => !have.has(c.id))) }
export const blank = (p: Partial<Move> = {}): Move => ({ id: uid(), name: '', cats: [], tags: [], created: Date.now(), videos: [], links: [], ...p })
export const update = (id: string, f: (m: Move) => Partial<Move>) => db.transaction('rw', db.moves, async () => { const m = await db.moves.get(id); if (m) await db.moves.update(id, f(m) as never) })
export const setVideos = (id: string, f: (v: Video[]) => Video[]) => update(id, m => ({ videos: f(m.videos) }))
/** Verbindung lösen, egal auf welcher Seite sie steht */
export const unlink = async (a: string, b: string) => { await update(a, m => ({ links: m.links.filter(x => x !== b) })); await update(b, m => ({ links: m.links.filter(x => x !== a) })) }
/** Technik löschen. Verbindungen und Glieder in Systemen verschwinden mit und kommen beim Rückgängigmachen zurück. */
export async function dropMove(m: Move) { const sys = (await db.systems.toArray()).filter(s => s.nodes.some(n => n.move === m.id)); const rel = (await db.moves.toArray()).filter(x => x.links.includes(m.id)); const { cut } = await import('./model'); for (const s of sys) await db.systems.update(s.id, { nodes: s.nodes.filter(n => n.move === m.id).reduce((l, n) => cut(l, n.id), s.nodes) }); for (const x of rel) await db.moves.update(x.id, { links: x.links.filter(i => i !== m.id) }); const u = await remove('moves', m.id); return async () => { await u(); for (const s of sys) await db.systems.update(s.id, { nodes: s.nodes }); for (const x of rel) await db.moves.update(x.id, { links: x.links }) } }
export async function dropCat(c: Cat, all: Cat[]) { const ids = [c.id, ...all.filter(x => x.parent === c.id).map(x => x.id)]; const hit = (await db.moves.toArray()).filter(m => m.cats.some(i => ids.includes(i))); const back = await Promise.all(ids.map(i => remove('movecats', i))); for (const m of hit) await db.moves.update(m.id, { cats: m.cats.filter(i => !ids.includes(i)) }); return async () => { for (const b of back) await b(); for (const m of hit) await db.moves.update(m.id, { cats: m.cats }) } }

/* ---------- Titel und Vorschaubild ---------- */
export const picId = (v: Pick<Video, 'id'>) => `combat:${v.id}`
const busy = new Set<string>()
/** Einmal je Video nachfragen. Ohne Internet oder Ergebnis bleibt der Link mit eigener Beschriftung nutzbar. */
export async function lookup(s: Settings, url: string): Promise<{ link?: string; title?: string | null; by?: string | null; pic?: string | null } | null> { const k = readUrl(url).kind; if (k === 'web' || k === 'instagram') return {}; if (!navigator.onLine || import.meta.env.VITE_DEMO === '1') return null; try { return await ask(s, '/functions/v1/video', { url }) } catch { return null } }
export async function keepPic(v: Pick<Video, 'id'>, pic?: string | null) { if (pic?.startsWith('data:image/')) await db.media.put({ id: picId(v), blob: await (await fetch(pic)).blob().then(b => b.arrayBuffer()), at: Date.now() }) }
export async function enrich(s: Settings, m: Move, v: Video) {
  if (busy.has(v.id)) return; const has = await db.media.get(picId(v)); if (has && v.seen) return; const k = readUrl(v.url).kind; if (k === 'web' || k === 'instagram') return; busy.add(v.id); const r = await lookup(s, v.url); if (!r) { busy.delete(v.id); return }
  await keepPic(v, r.pic); if (!v.seen || (r.title && !v.title)) await setVideos(m.id, l => l.map(x => (x.id === v.id ? { ...x, seen: true, title: r.title ?? x.title, by: r.by ?? x.by, url: r.link ?? x.url } : x)))
}

/* ---------- Export und Löschen ---------- */
export async function exportCombat() { const o: Record<string, unknown> = {}; for (const t of COMBAT_TABLES) o[t] = await db.table(t).toArray(); download(`roek-combat-${dayKey()}.json`, JSON.stringify({ app: 'roek-combat', createdAt: new Date().toISOString(), tables: o }), 'application/json') }
export async function wipeCombat() { const now = Date.now(); await db.transaction('rw', [...COMBAT_TABLES.map(t => db.table(t)), db.tombstones, db.settings, db.media], async () => { for (const t of COMBAT_TABLES) { const ids = await db.table(t).toCollection().primaryKeys() as string[]; await db.tombstones.bulkPut(ids.map(id => ({ id: `${t}:${id}`, tbl: t, row: id, at: now }))); await db.table(t).clear() } await db.media.where('id').startsWith('combat:').delete(); const s = await db.settings.get('main'); await db.settings.update('main', { combat: null, ext: { ...s!.ext, combat: false } }) }) }
