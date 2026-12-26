/** Kleiner beobachtbarer Wert, unabhängig von der Oberfläche */
export function store<T>(init: T) { let v = init; const s = new Set<() => void>(); return { get: () => v, set: (n: T) => { v = n; s.forEach(f => f()) }, sub: (f: () => void) => { s.add(f); return () => { s.delete(f) } } } }
