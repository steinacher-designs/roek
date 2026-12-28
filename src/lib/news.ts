import { asRemote, db, patchSettings } from './db'
import { store } from '../ui/store'
import type { Feature, Release } from '../releases'
import type { Settings } from './types'

/* Merkt sich, welche Versionen schon vorgestellt (shown) und welche gelesen (read) wurden.
   Maßgeblich ist der Eintrag auf dem Gerät. Eine Kopie in den Einstellungen nimmt der Abgleich auf andere Geräte mit. */
export interface NewsMark { shown: string; read: string }
/** Letzte Version ohne Vorstellung dessen, was danach kam. Gilt für alle, die RØK schon vor 2.10 genutzt haben. */
export const BEFORE = '2.7.19'
const ID = 'news'
export const mark = store<NewsMark | null>(null)

export const cmp = (a: string, b: string) => { const x = a.split('.').map(Number); const y = b.split('.').map(Number); for (let i = 0; i < 3; i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return Math.sign(d) } return 0 }
const later = (a?: string, b?: string) => (!a ? b : !b ? a : cmp(a, b) >= 0 ? a : b)
/** Neueste Version mit Eintrag in releases.ts */
export const NEWS = '2.10.0'
/** Kleine Version danach, die bewusst ohne Vorstellung bleibt. Sonst null. */
export const QUIET: string | null = '2.10.1'
const NOW = NEWS
const ok = (m: unknown): Partial<NewsMark> => { const o = (m ?? {}) as Partial<NewsMark>; const f = (v: unknown) => (typeof v === 'string' && /^\d+(\.\d+){0,2}$/.test(v) ? v : undefined); return { shown: f(o.shown), read: f(o.read) } }

/** Es gilt immer der weiteste Stand. Ohne jeden Eintrag war RØK schon vor dieser Anzeige installiert. */
export async function loadNews(): Promise<NewsMark> {
  const a = ok((await db.meta.get(ID))?.value); const b = ok((await db.settings.get('main'))?.news)
  const m = { shown: later(a.shown, b.shown) ?? BEFORE, read: later(a.read, b.read) ?? BEFORE }; mark.set(m); return m
}
async function save(p: Partial<NewsMark>) {
  const old = await loadNews(); const m = { shown: later(old.shown, p.shown)!, read: later(old.read, p.read)! }; mark.set(m); await db.meta.put({ id: ID, value: m })
  // Nur kurz nach einem Abgleich als eigene Änderung speichern. Sonst könnten alte Einstellungen dieses Geräts neuere überschreiben.
  const synced = Date.now() - (((await db.meta.get('lastSync'))?.value as number | undefined) ?? 0) < 15 * 60e3; const put = () => patchSettings({ news: m }); await (synced ? put() : asRemote(put))
}
export const setShown = (v = NOW) => save({ shown: v })
export const setRead = (v = NOW) => save({ shown: v, read: v })
export const unread = (m: NewsMark | null, v = NOW) => !!m && cmp(v, m.read) > 0

export interface Digest { from: string; to: string; date: string; count: number; neu: Feature[]; more: number; small: string[] }
const MAX = 5
/** Verpasste Versionen zu einer Übersicht zusammenfassen: das Neueste zuerst, dieselbe Funktion nur einmal, Kleineres gesammelt. */
export function digest(list: Release[], after: string, upto = NOW): Digest | null {
  const l = list.filter(r => cmp(r.v, after) > 0 && cmp(r.v, upto) <= 0).sort((a, b) => cmp(b.v, a.v)); if (!l.length) return null
  const seen = new Set<string>(); const all = l.flatMap(r => r.neu ?? []).filter(f => !seen.has(f.title) && !!seen.add(f.title)); const small = [...new Set([...l.flatMap(r => r.better ?? []), ...l.flatMap(r => r.fixed ?? [])])]
  return { from: l[l.length - 1].v, to: l[0].v, date: l[0].date, count: l.length, neu: all.slice(0, MAX), more: Math.max(0, all.length - MAX) + Math.max(0, small.length - 4), small: small.slice(0, 4) }
}
/** Ziel von „Ausprobieren“. Ausgeschaltete Erweiterungen führen zu ihrem Schalter, gesperrte haben kein Ziel. */
export function target(f: Feature, s: Settings, flag: (k: never) => boolean): string | null {
  const t = f.to; if (!t || (t.flag && !flag(t.flag as never))) return null
  return t.ext && !s.ext[t.ext] ? t.off ?? null : t.on
}
