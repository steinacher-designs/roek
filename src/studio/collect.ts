import type { Exercise, Template } from '../lib/types'
import { db } from '../lib/db'
import { flag } from '../lib/remote'
import { uid } from '../lib/format'
import { cleanDoc, withDefs, type CItem, type Doc, type ItemKind, type PDay, type PSet } from './model'
import type { Studio } from './store'
import { ownDef } from './ui'

export const KIND: Record<ItemKind, string> = { program: 'Programm', template: 'Training', exercise: 'Übung', routine: 'Routine', recipe: 'Rezept' }
/** Vorlage als Programm mit einem Tag, ohne Gewichte */
export const templateDoc = (t: Template): Doc => ({ name: t.name, desc: t.desc || t.muscles.join(', '), goal: 'Muskelaufbau', level: 2, place: 'Studio', weeks: 1, color: t.color, phases: [], days: [{ id: t.id, name: t.name, focus: t.muscles.join(', '), at: 0, warm: t.warmId?.startsWith('rt-') ? t.warmId : null, cool: t.coolId?.startsWith('rt-') ? t.coolId : null, items: t.items.map((i): PSet => { const w = i.sets.filter(x => x.type !== 'W'); const f = w[0]; return { ex: i.exerciseId, sets: Math.min(10, Math.max(1, w.length)), lo: f?.repMin ?? f?.repMax ?? 8, hi: f?.repMax ?? f?.repMin ?? 12, rest: i.rest ?? 90, ...(f?.time ? { sec: f.time } : {}), ...(i.superset ? { ss: i.superset.slice(0, 8) } : {}) } }) } as PDay] })
/** Inhalt, der mitreist, damit andere ihn nutzen können. Mitgeliefertes braucht nur seine Kennung. */
export function payload(x: Pick<CItem, 'k' | 'ref'>, s: Studio): unknown {
  const own = ownDef(s.d.exercises); if (x.k === 'program') { const i = s.items.get(x.ref) ?? s.own.map(p => s.items.get(p.id)).find(p => p?.origin?.id === x.ref); return !i || i.kind === 'original' || i.kind === 'drop' ? undefined : withDefs(i.doc, own) }
  if (x.k === 'template') { const t = s.d.templates.find(t => t.id === x.ref); return t && withDefs(templateDoc(t), own) } if (x.k === 'exercise') return own(x.ref) ?? undefined
  if (x.k === 'routine') { const r = s.d.routine(x.ref); return r && !r.id.startsWith('rt-') ? { name: r.name, role: r.role, steps: r.steps } : undefined } return undefined
}
export const canShare = (x: Pick<CItem, 'k' | 'ref'>) => x.k !== 'recipe' || !/^[0-9a-f-]{36}$/.test(x.ref)
/** Wohin ein Eintrag führt, wenn er am Gerät vorhanden ist */
export function target(x: CItem, s: Studio): string | null {
  if (x.k === 'program') return s.items.has(x.ref) || s.own.some(p => p.origin?.id === x.ref) || /^(o|d)-/.test(x.ref) ? `/studio/p/${x.ref}` : null; if (x.k === 'template') return s.d.templates.some(t => t.id === x.ref) ? `/vorlage/${x.ref}` : null
  if (x.k === 'exercise') return s.d.exercises.has(x.ref) ? `/uebung/${x.ref}` : null; if (x.k === 'routine') return s.d.routine(x.ref) ? `/routine/${x.ref}` : null; return s.d.settings.ext.fuel && flag('fuel') ? `/fuel/rezept/${x.ref}` : null
}
/** Übung aus einer gemeinsamen Sammlung in die eigene Bibliothek holen */
export async function takeExercise(x: CItem, def: NonNullable<PSet['def']>) { const same = (await db.exercises.toArray()).find(e => e.de.toLowerCase() === def.de.toLowerCase()); if (same) return same.id; await db.exercises.put({ id: x.ref, de: def.de, en: def.en, kind: def.kind as Exercise['kind'], unilateral: def.unilateral, primary: def.primary, secondary: def.secondary ?? [], equipment: def.equipment, desc: '', custom: true }); return x.ref }
export async function takeRoutine(x: CItem, r: { name?: string; role?: Template['role']; steps?: Template['steps'] }) { const l = (Array.isArray(r.steps) ? r.steps : []).slice(0, 40).filter(q => typeof q?.name === 'string'); if (!l.length) return null; const id = uid(); await db.templates.add({ id, name: String(r.name ?? x.name).slice(0, 60), color: '#8E8A5E', sport: 'other', desc: '', muscles: [], items: [], order: 999, role: r.role === 'cool' || r.role === 'mob' ? r.role : 'warm', steps: l.map(q => ({ ...q, id: uid() })) }); return id }
export const docOf = (v: unknown) => cleanDoc(v)
