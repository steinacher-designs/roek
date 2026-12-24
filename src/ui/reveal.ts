import type { Award } from '../lib/types'
export function createReveal() {
  let v: Award[] = []; const s = new Set<() => void>(); const set = (n: Award[]) => { v = n; s.forEach(f => f()) }
  return { store: { get: () => v, sub: (f: () => void) => { s.add(f); return () => { s.delete(f) } } }, show: (a: Award[]) => { if (a.length) set([...v, ...a]) }, next: () => set(v.slice(1)) }
}
