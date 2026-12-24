import { useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'

function store<T>(init: T) { let v = init; const s = new Set<() => void>(); return { get: () => v, set: (n: T) => { v = n; s.forEach(f => f()) }, sub: (f: () => void) => { s.add(f); return () => { s.delete(f) } } } }
export function useStore<T>(st: { get: () => T; sub: (f: () => void) => () => void }) { return useSyncExternalStore(st.sub, st.get) }

export const DEMO = import.meta.env.VITE_DEMO === '1'
/** Bildpfad. Die HTML-Einzeldatei bringt ihre Bilder eingebettet mit. */
export const asset = (p: string): string => (DEMO && (window as unknown as { ROEK?: Record<string, string> }).ROEK?.[p]) || `${import.meta.env.BASE_URL}${p}`
/* Navigation über den URL-Hash: funktioniert auf GitHub Pages ohne Serverregeln.
   Die Demo läuft in einem Rahmen ohne eigene Adresse und merkt sich den Weg selbst. */
export const route = store(DEMO ? '/' : location.hash.slice(1) || '/')
let depth = 0
const trail: string[] = ['/']
const show = (p: string) => { route.set(p); scrollTo(0, 0) }
if (DEMO) document.addEventListener('click', e => { const a = (e.target as HTMLElement).closest?.('a[href^="#/"]'); if (a) { e.preventDefault(); go(a.getAttribute('href')!.slice(1)) } })
else addEventListener('hashchange', () => show(location.hash.slice(1) || '/'))
export const go = (p: string, replace = false) => {
  if (DEMO) { if (replace) trail[trail.length - 1] = p; else trail.push(p); return show(p) }
  if (replace) location.replace(`#${p}`); else { depth++; location.hash = p }
}
export const back = (fallback = '/') => {
  if (DEMO) { if (trail.length > 1) { trail.pop(); show(trail[trail.length - 1]) } else go(fallback, true); return }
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

/** Schreibgeschützte Uhr: Komponenten lesen die Zeit neu, gerechnet wird immer aus Zeitstempeln */
export const clockStore = store(Date.now())
setInterval(() => { if (!document.hidden) clockStore.set(Date.now()) }, 250)
document.addEventListener('visibilitychange', () => clockStore.set(Date.now()))
export const useNow = () => useStore(clockStore)
