import type { Session, Settings } from './types'
import { cloudConfig } from './cloud'
import { db } from './db'
import { dayKey } from './format'
import { active } from './active'
import { ask, privacy, setPrivacy } from './remote'

/* Freiwillige Nutzungsstatistik. Ohne Zustimmung entsteht kein einziger Eintrag, auch nicht auf dem Gerät.
   Gezählt werden nur feste Ereignisnamen. Übungen, Gewichte, Texte, Fotos und Körperwerte kommen nie vor. */
export type EventName = 'app_open' | 'signup' | 'onboarding' | 'training_start' | 'training_done' | 'training_abort' | 'template_used' | 'scanner' | 'duo_on' | 'battle_start' | 'foryou_used' | 'recap_view' | 'garmin_on' | 'strava_on' | 'feedback_sent' | 'sync_failed'
interface Ev { id: string; n: EventName; at: string; ld: string; lh: number; v: string; p?: { min?: number; sport?: string; tpl?: string } }
interface Err { kind: 'app' | 'sync'; msg: string; place: string; v: string; c: number }
interface Box { dev: string; q: Ev[]; e: Err[] }
const KEY = 'usage'; const FULL = 500
let box: Box | null = null; let cfg: Settings | null = null; let chain: Promise<unknown> = Promise.resolve()
const lock = <T>(f: () => Promise<T>): Promise<T> => { const r = chain.then(f, f); chain = r.catch(() => {}); return r }
const open = async (): Promise<Box> => (box ??= ((await db.meta.get(KEY))?.value as Box | undefined) ?? { dev: crypto.randomUUID(), q: [], e: [] })
const save = () => db.meta.put({ id: KEY, value: box })

export function track(n: EventName, p?: Ev['p']) {
  if (!privacy.get().stats || import.meta.env.VITE_DEMO === '1') return
  void lock(async () => { const b = await open(); const d = new Date(); b.q.push({ id: crypto.randomUUID(), n, at: d.toISOString(), ld: dayKey(), lh: d.getHours(), v: __APP_VERSION__, ...(p ? { p } : {}) }); if (b.q.length > FULL) b.q.splice(0, b.q.length - FULL); await save() }).then(() => { clearTimeout(soon); soon = setTimeout(() => void flush(), 4000) })
}
let soon: ReturnType<typeof setTimeout> | undefined
/** Zahlen, Adressen und alles in Anführungszeichen entfernen, damit keine persönlichen Angaben in einer Fehlermeldung landen */
export const scrub = (t: string) => t.replace(/https?:\/\/\S+/g, '…').replace(/[\w.+-]+@[\w-]+\.\w+/g, '…').replace(/(["'„“`]).*?["'“”`]/g, '…').replace(/\d+/g, '#').slice(0, 200)
export function report(kind: Err['kind'], e: unknown) {
  if (!privacy.get().reports || import.meta.env.VITE_DEMO === '1') return
  const x = e as Error; const msg = scrub(`${x?.name ?? 'Error'}: ${x?.message ?? e}`); const place = (/([\w.-]+\.js):(\d+):(\d+)/.exec(x?.stack ?? '') ?? []).slice(1, 4).join(':').replace(/-[\w-]{8}\.js/, '.js')
  void lock(async () => { const b = await open(); const o = b.e.find(y => y.msg === msg && y.place === place); if (o) o.c++; else if (b.e.length < 20) b.e.push({ kind, msg, place, v: __APP_VERSION__, c: 1 }); await save() })
}
const device = () => {
  const u = navigator.userAgent; const touch = navigator.maxTouchPoints > 1; const ios = /iPhone|iPad|iPod/.test(u) || (/Macintosh/.test(u) && touch)
  return { v: __APP_VERSION__, pwa: matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true, dev: !touch ? 'desktop' : Math.min(screen.width, screen.height) >= 600 ? 'tablet' : 'phone', os: ios ? 'iOS' : /Android/.test(u) ? 'Android' : /Mac/.test(u) ? 'macOS' : /Win/.test(u) ? 'Windows' : /Linux/.test(u) ? 'Linux' : 'andere', browser: /Edg/.test(u) ? 'Edge' : /Samsung/.test(u) ? 'Samsung' : /Firefox|FxiOS/.test(u) ? 'Firefox' : /Chrome|CriOS/.test(u) ? 'Chrome' : /Safari/.test(u) ? 'Safari' : 'andere' }
}
export const techInfo = () => { const { v, os, browser, dev, pwa } = device(); return { v, os, browser, dev, pwa: pwa ? 'App' : 'Browser' } }
/** Wartendes senden. Doppeltes erkennt der Server an der Kennung, deshalb darf ein Versuch gefahrlos wiederholt werden. */
export function flush(keepalive = false): Promise<void> {
  return lock(async () => {
    const p = privacy.get(); if (!cfg || !cloudConfig(cfg) || !navigator.onLine || (!p.stats && !p.reports)) return; const b = await open(); const q = p.stats ? b.q.slice(0, 200) : []; const e = p.reports ? [...b.e] : []; if (!p.stats && !e.length) return
    try { await ask(cfg, '/rest/v1/rpc/app_events', { p: { stats: p.stats, reports: p.reports, dev: { id: b.dev, ...device() }, events: q, errors: e } }, { keepalive, anon: true }); const ids = new Set(q.map(x => x.id)); b.q = b.q.filter(x => !ids.has(x.id)); b.e = b.e.slice(e.length); await save(); if (b.q.length) setTimeout(() => void flush(), 1000) } catch { /* bleibt in der Warteschlange */ }
  })
}
/** Zustimmung ändern. Beim Ausschalten verschwinden Warteschlange, Kennung und alles bisher Gesendete. */
export async function consent(p: { stats?: boolean; reports?: boolean }) {
  const was = privacy.get(); await setPrivacy({ ...p, asked: Date.now() })
  if (p.stats === false && (was.stats || (await db.meta.get(KEY)))) await lock(async () => { const b = await open(); const dev = b.dev; box = { dev: crypto.randomUUID(), q: [], e: b.e }; if (p.reports === false) { await db.meta.delete(KEY); box = null } else await save(); if (cfg) { try { await ask(cfg, '/rest/v1/rpc/app_forget', { p_dev: dev }, { anon: true }) } catch { await db.meta.put({ id: 'forget', value: [...(((await db.meta.get('forget'))?.value as string[]) ?? []), dev] }) } } })
  if (p.reports === false) await lock(async () => { if (box) box.e = []; if (await db.meta.get(KEY)) { (await open()).e = []; await save() } })
  if (p.stats && !was.stats) track('app_open')
}
const stock = (id?: string | null) => (id ? (/^(tpl|rt|c)-/.test(id) ? id : 'own') : null)
let begun = false
export function startUsage(s: Settings) {
  cfg = s; if (begun || import.meta.env.VITE_DEMO === '1') return; begun = true
  track('app_open'); let away = 0
  addEventListener('error', e => report('app', e.error ?? e.message)); addEventListener('unhandledrejection', e => report('app', e.reason))
  addEventListener('online', () => void flush()); setTimeout(() => void flush(), 5000); setInterval(() => { if (!document.hidden) void flush() }, 5 * 60e3)
  document.addEventListener('visibilitychange', () => { if (document.hidden) { away = Date.now(); void flush(true) } else if (Date.now() - away > 30 * 60e3) track('app_open') })
  // Ein Widerruf ohne Internet wird nachgeholt
  void db.meta.get('forget').then(async m => { const l = (m?.value as string[]) ?? []; for (const d of l) await ask(s, '/rest/v1/rpc/app_forget', { p_dev: d }, { anon: true }); if (l.length) await db.meta.delete('forget') }).catch(() => {})
  active.watch((what: 'start' | 'done' | 'abort', x: Session) => { const sport = x.sport; if (what === 'start') { track('training_start', { sport }); const t = stock(x.templateId); if (t) track('template_used', { tpl: t }) } else if (what === 'done') track('training_done', { sport, min: Math.round(x.duration / 60) }); else track('training_abort', { sport }) })
}
