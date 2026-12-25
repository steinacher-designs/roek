import { useLayoutEffect, useRef } from 'react'

/* Übergänge. Bewegt werden nur transform und opacity, alles ist jederzeit unterbrechbar. */
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
export const EASE = 'cubic-bezier(.22, .8, .24, 1)'

/** Verschwindendes Element als kurze, unbedienbare Kopie auslaufen lassen. Der Zustand der App wartet nie auf eine Bewegung. */
export function leave(node: HTMLElement | null, to: Keyframe, ms: number, z?: number) {
  if (!node?.isConnected || calm() || document.hidden) return
  const css = getComputedStyle(node); const from: Keyframe = { transform: css.transform, opacity: css.opacity }
  const c = node.cloneNode(true) as HTMLElement
  c.setAttribute('aria-hidden', 'true'); c.inert = true; c.dataset.leaving = ''; c.removeAttribute('role'); c.querySelectorAll('[id]').forEach(x => x.removeAttribute('id'))
  c.style.animation = 'none'; c.style.transition = 'none'; c.style.pointerEvents = 'none'; if (z != null) c.style.zIndex = String(z)
  const scroll = node.querySelector('.body')?.scrollTop ?? 0
  queueMicrotask(() => {
    if (node.isConnected) return
    document.body.append(c); if (scroll) c.querySelector('.body')!.scrollTop = scroll
    c.animate([from, to], { duration: ms, easing: EASE, fill: 'forwards' }); setTimeout(() => c.remove(), ms + 20)
  })
}

let ghost: HTMLElement | null = null; let rest = 0
/** Art des Seitenwechsels: Haupttab, Unterseite hinein, Unterseite zurück oder Wechsel innerhalb einer Seite */
export type Way = 'tab' | 'in' | 'back' | 'none'
const SHIFT: Record<Way, [string, string]> = { tab: ['0px', '6px'], in: ['26px', '0px'], back: ['-18px', '0px'], none: ['0px', '0px'] }
export function turn(way: Way) {
  const st = document.documentElement.style; st.setProperty('--px', SHIFT[way][0]); st.setProperty('--py', SHIFT[way][1])
  // Später eingefügte Inhalte derselben Seite blenden nur noch ein, ohne seitliche Bewegung
  clearTimeout(rest); if (way === 'in' || way === 'back') rest = window.setTimeout(() => { st.setProperty('--px', '0px'); st.setProperty('--py', '4px') }, 420)
  ghost?.remove(); ghost = null
  const old = document.querySelector<HTMLElement>('main.page')
  // Sehr lange Seiten nicht kopieren, dort genügt das Einblenden
  if (way === 'none' || !old || calm() || document.hidden || old.getElementsByTagName('*').length > 1400) return
  const r = old.getBoundingClientRect(); const c = old.cloneNode(true) as HTMLElement
  c.setAttribute('aria-hidden', 'true'); c.inert = true; c.dataset.leaving = ''; c.querySelectorAll('.dock').forEach(x => x.remove()); c.querySelectorAll('[id]').forEach(x => x.removeAttribute('id'))
  Object.assign(c.style, { position: 'fixed', top: `${r.top}px`, left: `${r.left}px`, width: `${r.width}px`, margin: '0', pointerEvents: 'none', zIndex: '0' })
  // Nicht in <main> der neuen Seite, sonst gäbe es kurz zwei Hauptbereiche
  document.body.append(c); ghost = c
  const x = way === 'in' ? '-14px' : way === 'back' ? '22px' : '0px'
const ms = way === 'tab' ? 130 : 170
  c.animate([{ opacity: 1 }, { opacity: 0, transform: `translateX(${x})` }], { duration: ms, easing: 'ease-out', fill: 'forwards' }); setTimeout(() => { c.remove(); if (ghost === c) ghost = null }, ms + 20)
}
/** Beim Entfernen aus der Oberfläche sanft auslaufen lassen */
export function useLeave<T extends HTMLElement>(to: Keyframe, ms: number, z?: number) {
  const ref = useRef<T>(null)
  useLayoutEffect(() => { const n = ref.current; return () => leave(n, to, ms, z) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return ref
}
