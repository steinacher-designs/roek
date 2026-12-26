import type { Exercise, Template } from './types'
import { asRemote, db } from './db'
import { LIBRARY } from '../data/exercises'
import { MOVES, moveById, type Move } from '../data/moves'

/* Veröffentlichte Inhalte in die Bibliothek übernehmen. Eigene Übungen, eigene Änderungen, Notizen und Trainings bleiben immer unangetastet. */
export interface Item { kind: 'exercise' | 'template' | 'routine' | 'move'; id: string; data: Record<string, unknown> | null }
const FIELDS = ['de', 'en', 'primary', 'secondary', 'equipment', 'unilateral', 'desc'] as const
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
/** Vergleich ohne Zeitstempel und ohne Felder, die RØK selbst ergänzt */
const plain = (t: unknown) => { const { updatedAt: _u, order: _o, ...r } = t as Record<string, unknown>; return r }
const KEY = 'content:last'
export async function apply(items: Item[]) {
  const last = ((await db.meta.get(KEY))?.value ?? {}) as Record<string, Record<string, unknown>>; const next: typeof last = {}; const stock = new Map(LIBRARY.map(e => [e.id, e])); const all = [...items]
  // Was es am Server nicht mehr gibt, gilt als zurückgenommen
  for (const k of Object.keys(last)) if (!items.some(i => `${i.kind}:${i.id}` === k)) { const [kind, ...id] = k.split(':'); all.push({ kind: kind as Item['kind'], id: id.join(':'), data: null }) }
  await asRemote(() => db.transaction('rw', [db.exercises, db.templates, db.sessions, db.plan, db.recurring, db.tombstones, db.meta], async () => {
    for (const i of all) {
      const k = `${i.kind}:${i.id}`; const old = last[k]; if (i.data) next[k] = i.data
      if (i.kind === 'exercise') {
        const have = await db.exercises.get(i.id); const base = stock.get(i.id); if (have?.custom) continue
        const want = (i.data ?? base) as unknown as Exercise | undefined
        if (!have) { if (i.data && !old) await db.exercises.put({ ...(i.data as unknown as Exercise), updatedAt: 1 }) }
        else if (!want) { const used = (await db.sessions.filter(s => s.exercises.some(e => e.exerciseId === i.id)).count()) + (await db.templates.filter(t => t.items.some(x => x.exerciseId === i.id)).count()); if (used) await db.exercises.update(i.id, { archived: true }); else await db.exercises.delete(i.id) }
        else { const p: Record<string, unknown> = {}; for (const f of FIELDS) if (want[f] !== undefined && !same(have[f], want[f]) && (same(have[f], old?.[f]) || same(have[f], base?.[f]))) p[f] = want[f]; if (i.data && old === undefined && have.archived && !base) p.archived = false; if (Object.keys(p).length) await db.exercises.update(i.id, p as Partial<Exercise>) }
      } else if (i.kind === 'template' || i.kind === 'routine') {
        const have = await db.templates.get(i.id); const mine = have && old && !same(plain(have), plain(old))
        if (i.data) { if (have ? old && !mine : !old && !(await db.tombstones.get(`templates:${i.id}`))) await db.templates.put({ ...(i.data as unknown as Template), order: have?.order ?? 100 + (await db.templates.count()), updatedAt: 1 }) }
        else if (have && old && !mine && !(await db.plan.filter(p => p.templateId === i.id).count()) && !(await db.recurring.filter(p => p.templateId === i.id).count())) await db.templates.delete(i.id)
      }
    }
    await db.meta.put({ id: KEY, value: next })
  }))
  moves(next)
}
const own = new Map(MOVES.map(m => [m.id, { ...m }]))
/** Anleitungen der Aufwärmübungen überlagern, ohne sie zu speichern */
function moves(l: Record<string, Record<string, unknown>>) {
  for (let i = MOVES.length - 1; i >= 0; i--) { const o = own.get(MOVES[i].id); if (o) Object.assign(MOVES[i], o); else { moveById.delete(MOVES[i].id); MOVES.splice(i, 1) } }
  for (const [k, d] of Object.entries(l)) if (k.startsWith('move:')) { const m = moveById.get(d.id as string); if (m) Object.assign(m, d); else { const n = d as unknown as Move; MOVES.push(n); moveById.set(n.id, n) } }
}
export async function loadMoves() { moves(((await db.meta.get(KEY))?.value ?? {}) as Record<string, Record<string, unknown>>) }
