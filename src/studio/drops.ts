import type { Settings } from '../lib/types'
import { ask, privacy } from '../lib/remote'
import { db } from '../lib/db'
import { store } from '../lib/signal'
import { useStore } from '../ui/store'
import type { CItem, Cover, Doc } from './model'

/** Veröffentlichungen von RØK. Gestaltet und freigegeben werden sie in der Verwaltung. */
export interface DropDoc { cover?: Cover | null; programs?: { id: string; doc: Doc; cover: Cover | null }[]; covers?: { name: string; doc: Cover }[]; cols?: { name: string; desc: string; items: CItem[] }[]; challenge?: { title: string; text: string; ref: string; units: number; days: number } | null }
export interface Drop { id: string; title: string; text: string; doc: DropDoc; at: string; changed: string }
const drops = store<Drop[]>([]); const KEY = 'studio:drops'; let last = 0; let read = false
export const useDrops = () => useStore(drops); export const dropsNow = () => drops.get(); export const dropDoc = (id: string) => drops.get().find(d => d.id === id)
/** Höchstens stündlich, nur bei geöffnetem Studio und nur, wenn „Neuigkeiten abrufen“ erlaubt ist */
export async function loadDrops(s: Settings, force = false) {
  if (!read) { read = true; const c = (await db.meta.get(KEY))?.value as Drop[] | undefined; if (c) drops.set(c) }
  if (import.meta.env.VITE_DEMO === '1' || !privacy.get().online || !navigator.onLine || (!force && Date.now() - last < 36e5)) return; last = Date.now()
  try { const r = await ask<Drop[]>(s, '/rest/v1/rpc/studio_drops', {}); if (Array.isArray(r)) { drops.set(r); await db.meta.put({ id: KEY, value: r }) } } catch { /* gespeicherter Stand bleibt */ }
}
