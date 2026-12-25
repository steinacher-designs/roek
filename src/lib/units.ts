import { db } from './db'
import { active } from './active'
import { fitLoad, type LoadCtx } from './smart'
import { setUnits, unitFor, type Unit } from './format'
import type { Exercise, Location } from './types'

/** Einheit am Ort vor der zuletzt verwendeten Einheit der Übung. Alles andere folgt der Einstellung im Profil. */
export const resolveUnits = (list: Exercise[], loc?: Location | null) => new Map(list.flatMap(e => { const u = loc?.units?.[e.id] ?? e.unit; return u ? [[e.id, u] as [string, Unit]] : [] }))

/** Einheit einer Übung dauerhaft wechseln. Gespeicherte Gewichte bleiben unverändert, nur die Anzeige wechselt. */
export async function switchUnit(ex: Exercise, to: Unit, d: LoadCtx & { exList: Exercise[] }) {
  if (unitFor(ex.id) === to) return
  const m = resolveUnits(d.exList, d.location); m.set(ex.id, to); setUnits(m)
  await db.transaction('rw', db.exercises, db.locations, async () => {
    await db.exercises.update(ex.id, { unit: to })
    if (d.location) { const l = await db.locations.get(d.location.id); if (l) await db.locations.update(l.id, { units: { ...l.units, [ex.id]: to } }) }
  })
  // Offene, automatisch berechnete Aufwärmsätze auf ein Gewicht bringen, das es an diesem Gerät gibt
  if (active.get()?.exercises.some(e => e.exerciseId === ex.id)) active.update(s => s.exercises.forEach(e => { if (e.exerciseId === ex.id && (ex.warmup?.round ?? true)) e.sets.forEach(x => { if (x.type === 'W' && !x.done && x.auto && x.pct != null && x.ref) x.weight = fitLoad(ex, (x.ref * x.pct) / 100, d) }) }))
}
/** Wieder der Einstellung im Profil folgen */
export async function clearUnit(ex: Exercise, d: LoadCtx) {
  await db.transaction('rw', db.exercises, db.locations, async () => { await db.exercises.update(ex.id, { unit: null }); if (d.location) { const l = await db.locations.get(d.location.id); if (l?.units?.[ex.id]) { const { [ex.id]: _, ...units } = l.units; await db.locations.update(l.id, { units }) } } })
}
