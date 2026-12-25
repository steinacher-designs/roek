import { useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { turn, type Way } from './motion'

export function store<T>(init: T) { let v = init; const s = new Set<() => void>(); return { get: () => v, set: (n: T) => { v = n; s.forEach(f => f()) }, sub: (f: () => void) => { s.add(f); return () => { s.delete(f) } } } }
export function useStore<T>(st: { get: () => T; sub: (f: () => void) => () => void }) { return useSyncExternalStore(st.sub, st.get) }

export const DEMO = import.meta.env.VITE_DEMO === '1'
/** Bildpfad. Die HTML-Einzeldatei bringt ihre Bilder eingebettet mit. */
export const asset = (p: string): string => (DEMO && (window as unknown as { ROEK?: Record<string, string> }).ROEK?.[p]) || `${import.meta.env.BASE_URL}${p}`
/* Navigation über den URL-Hash: funktioniert auf GitHub Pages ohne Serverregeln.
   Die Demo läuft in einem Rahmen ohne eigene Adresse und merkt sich den Weg selbst. */
/** Link „Passwort zurücksetzen“ aus der Mail. Die Angaben verlassen die Adresszeile sofort. */
export const recovery: { access?: string; refresh?: string; failed?: boolean } | null = (() => {
  if (DEMO || !/(^#|&)(access_token|error_code)=/.test(location.hash)) return null
  const q = new URLSearchParams(location.hash.slice(1)); history.replaceState(null, '', '#/verbindungen?passwort'); return q.get('type') === 'recovery' && q.get('access_token') ? { access: q.get('access_token')!, refresh: q.get('refresh_token')! } : { failed: true }
})()
export const route = store(DEMO ? '/' : location.hash.slice(1) || '/')
let depth = 0
const trail: string[] = [DEMO ? '/' : route.get()]
const TOP = /^\/(training|plan|analyse|profil)?$/
const page = (p: string) => p.split('?')[0]; const root = (p: string) => p.split('/')[1] ?? ''
/** Letzte Scrollposition je Seite. Zurück und Tabwechsel landen dort, wo man war, neue Unterseiten beginnen oben. */
const spots = new Map<string, number>()
if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
function wayTo(from: string, to: string, back: boolean): Way {
  const a = page(from); const b = page(to)
  if (a === b || (root(a) === root(b) && /^(training|analyse|auszeichnungen)$/.test(root(a)))) return 'none'
  return TOP.test(b) && (TOP.test(a) || !back) ? 'tab' : back ? 'back' : 'in'
}
const show = (p: string, back = false, plain = false) => {
  const from = route.get(); if (from === p) return
  spots.set(page(from), scrollY); const way = wayTo(from, p, back); turn(plain ? 'none' : way); route.set(p)
  const y = way !== 'none' && (back || TOP.test(page(p))) ? spots.get(page(p)) ?? 0 : 0; scrollTo(0, y)
  // Nachgeladene Inhalte: einmal nachziehen, sobald die Seite hoch genug ist
  if (y && Math.abs(scrollY - y) > 2) { let n = 0; const f = () => { if (route.get() !== p || n++ > 12) return; scrollTo(0, y); if (Math.abs(scrollY - y) > 2) requestAnimationFrame(f) }; requestAnimationFrame(f) }
}
if (DEMO) document.addEventListener('click', e => { const a = (e.target as HTMLElement).closest?.('a[href^="#/"]'); if (a) { e.preventDefault(); go(a.getAttribute('href')!.slice(1)) } })
else {
  // Die Wischgeste von iOS bringt ihre eigene Bewegung mit, dann bleibt RØK ruhig
  let own = false; addEventListener('popstate', e => { own = !!(e as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition })
  addEventListener('hashchange', () => { const p = location.hash.slice(1) || '/'; const back = trail.length > 1 && trail[trail.length - 2] === p; if (back) trail.pop(); else if (swap) trail[trail.length - 1] = p; else trail.push(p); swap = false; show(p, back, own); own = false })
}
let swap = false
export const go = (p: string, replace = false) => {
  if (DEMO) { if (replace) trail[trail.length - 1] = p; else trail.push(p); return show(p) }
  if (replace) { if (route.get() !== p) swap = true; location.replace(`#${p}`) } else { depth++; location.hash = p }
}
export const back = (fallback = '/') => {
  if (DEMO) { if (trail.length > 1) { trail.pop(); show(trail[trail.length - 1], true) } else go(fallback, true); return }
  if (depth > 0) { depth--; history.back() } else go(fallback, true)
}

/* Kurzmeldung mit Rückgängig */
export interface Toast { id: number; text: string; undo?: () => unknown; label?: string }
export const toasts = store<Toast | null>(null)
let tid = 0
export function toast(text: string, undo?: () => unknown) { const id = ++tid; toasts.set({ id, text, undo }); setTimeout(() => { if (toasts.get()?.id === id) toasts.set(null) }, undo ? 6000 : 3200) }

/* Rückfragen als Bottom Sheet, nie als Browser-Dialog */
export interface Ask { title: string; text?: ReactNode; actions: { label: string; value: string; kind?: 'main' | 'rust' | 'soft' }[]; done: (v: string | null) => void }
export const asks = store<Ask | null>(null)
export const ask = (a: Omit<Ask, 'done'>) => new Promise<string | null>(ok => asks.set({ ...a, done: v => { asks.set(null); ok(v) } }))
export const confirmDelete = async (title: string, text?: ReactNode, label = 'Löschen') => (await ask({ title, text, actions: [{ label, value: 'y', kind: 'rust' }, { label: 'Abbrechen', value: 'n', kind: 'soft' }] })) === 'y'

/* Zahlenfeld */
export interface Pad { id: string; label: string; unit?: string; value: number | null; mode?: 'dec' | 'int' | 'clock'; step?: number; onChange: (v: number | null) => void; next?: () => void; nextLabel?: string; chips?: { label: string; value?: number; run?: () => void }[]; hint?: ReactNode }
export const pad = store<Pad | null>(null)
export const closePad = () => pad.set(null)
/** Nur die Kennung des offenen Feldes, damit nicht jede Änderung alle Felder neu zeichnet */
export const usePadId = () => useSyncExternalStore(pad.sub, () => pad.get()?.id ?? null)

/** Schreibgeschützte Uhr: Komponenten lesen die Zeit neu, gerechnet wird immer aus Zeitstempeln */
export const clockStore = store(Date.now())
setInterval(() => { if (!document.hidden) clockStore.set(Date.now()) }, 250)
document.addEventListener('visibilitychange', () => clockStore.set(Date.now()))
export const useNow = () => useStore(clockStore)
/** Wechselt nur um Mitternacht oder zur vollen Stunde. Für Ansichten, die keine Sekunden brauchen. */
const hourStore = store(new Date().toDateString() + new Date().getHours())
clockStore.sub(() => { const n = new Date(clockStore.get()); const h = n.toDateString() + n.getHours(); if (h !== hourStore.get()) hourStore.set(h) })
export const useHour = () => useStore(hourStore)
