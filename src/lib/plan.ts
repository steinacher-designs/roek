import type { Activity, PlanEntry, Recurring, Session, Template } from './types'
import { db, remove } from './db'
import { addDays, dayKey, diffDays, uid, weekday, weekStart } from './format'

/** Welche wiederkehrenden Einträge fallen auf den Tag? */
export const recursOn = (r: Recurring, day: string) =>
  r.weekday === weekday(day) && day >= r.from && (!r.until || day <= r.until) && (diffDays(weekStart(day), weekStart(r.from)) / 7) % Math.max(1, r.every) === 0

/** Wiederkehrende Einheiten für einen Zeitraum anlegen. Feste IDs verhindern Doppeleinträge, übersprungene Tage bleiben übersprungen. */
export async function materialize(from: string, to: string) {
  const rec = await db.recurring.toArray(); if (!rec.length) return
  const add: PlanEntry[] = []
  for (let d = from; d <= to; d = addDays(d, 1)) for (const r of rec) if (recursOn(r, d)) {
    const id = `rec:${r.id}:${d}`
    add.push({ id, date: d, order: 0, templateId: r.templateId, name: r.name, color: r.color, sport: r.sport, rest: r.rest, recurringId: r.id })
  }
  if (!add.length) return
  let added: PlanEntry[] = []
  await db.transaction('rw', db.plan, async () => {
    const have = new Set((await db.plan.bulkGet(add.map(a => a.id))).filter(Boolean).map(x => x!.id))
    const miss = add.filter(a => !have.has(a.id)); if (miss.length) await db.plan.bulkAdd(miss)
    added = miss
  })
  await matchPast(added)
}
/** Neu angelegte Einträge mit Einheiten verknüpfen, die an diesem Tag schon absolviert sind */
async function matchPast(list: PlanEntry[]) {
  const l = list.filter(e => !e.rest && e.date <= dayKey()); if (!l.length) return
  const used = new Set((await db.plan.toArray()).flatMap(p => [p.sessionId, p.activityId])); const acts = await db.activities.toArray(); const ses = await db.sessions.where('status').equals('done').toArray()
  for (const e of l) {
    const s = e.sport === 'strength' ? ses.find(x => !used.has(x.id) && x.templateId === e.templateId && dayKey(x.startedAt) === e.date) : undefined
    const a = e.sport !== 'strength' ? acts.find(x => !used.has(x.id) && x.sport === e.sport && x.day === e.date) : undefined
    if (s) { used.add(s.id); await db.plan.update(e.id, { sessionId: s.id }) } else if (a) { used.add(a.id); await db.plan.update(e.id, { activityId: a.id }) }
  }
}
export const entryFrom = (t: Template | null, date: string, order = 0): PlanEntry =>
  t ? { id: uid(), date, order, templateId: t.id, name: t.name, color: t.color, sport: t.sport } : { id: uid(), date, order, name: 'Ruhetag', color: '#484B47', sport: 'other', rest: true }

export async function moveEntry(id: string, date: string) {
  const e = await db.plan.get(id); if (!e || e.date === date) return
  const orig = e.movedFrom ?? e.date
  await db.plan.update(id, { date, movedFrom: orig === date ? null : orig })
}
export async function deleteEntry(e: PlanEntry): Promise<() => Promise<unknown>> {
  if (e.recurringId) { await db.plan.update(e.id, { skipped: true }); return () => db.plan.update(e.id, { skipped: false }) }
  return remove('plan', e.id)
}
/** Woche kopieren: ohne Verknüpfung zu absolvierten Einheiten */
export async function copyWeek(from: string, to: string): Promise<number> {
  const src = (await db.plan.where('date').between(from, addDays(from, 6), true, true).toArray()).filter(e => !e.skipped)
  const n = src.map(e => ({ ...e, id: uid(), date: addDays(to, diffDays(e.date, from)), movedFrom: null, recurringId: null, sessionId: null, activityId: null }))
  await db.plan.bulkAdd(n); return n.length
}
export async function repeatWeek(from: string, every = 1): Promise<number> {
  const src = (await db.plan.where('date').between(from, addDays(from, 6), true, true).toArray()).filter(e => !e.skipped && !e.recurringId)
  await db.transaction('rw', db.recurring, db.plan, async () => {
    for (const e of src) {
      const r: Recurring = { id: uid(), weekday: weekday(e.date), templateId: e.templateId, name: e.name, color: e.color, sport: e.sport, rest: e.rest, from: e.date, every }
      await db.recurring.add(r)
      await db.plan.delete(e.id); await db.plan.add({ ...e, id: `rec:${r.id}:${e.date}`, recurringId: r.id })
    }
  })
  return src.length
}
/** Wiederholung beenden: künftige offene Einträge entfernen, vergangene behalten */
export async function stopRecurring(id: string) {
  const t = dayKey()
  await db.transaction('rw', db.plan, db.recurring, db.tombstones, async () => {
    for (const e of await db.plan.where('recurringId').equals(id).toArray()) {
      if (e.date >= t && !e.sessionId && !e.activityId) await remove('plan', e.id); else await db.plan.update(e.id, { recurringId: null })
    }
    await remove('recurring', id)
  })
}
/** Absolvierte Einheit dem Plan zuordnen: ausdrücklich gestarteter Eintrag, sonst passender offener Eintrag desselben Tages */
export async function linkPlan(o: { planId?: string | null; day: string; templateId?: string | null; sport: Session['sport']; sessionId?: string; activityId?: string }) {
  const link = { sessionId: o.sessionId ?? null, activityId: o.activityId ?? null }
  if (o.planId && (await db.plan.get(o.planId))) { await db.plan.update(o.planId, link); return o.planId }
  const c = (await db.plan.where('date').equals(o.day).toArray()).filter(e => !e.sessionId && !e.activityId && !e.rest && !e.skipped)
  const m = (o.templateId && c.find(e => e.templateId === o.templateId)) || (o.sport !== 'strength' ? c.find(e => e.sport === o.sport) : undefined)
  if (m) { await db.plan.update(m.id, link); return m.id }
  return null
}
export async function unlinkPlan(id: string) { await db.plan.filter(e => e.sessionId === id || e.activityId === id).modify(e => { e.sessionId = null; e.activityId = null }) }

/* ---------- Doppelte Aktivitäten ---------- */
export function findDuplicate(a: Pick<Activity, 'startedAt' | 'distance' | 'duration' | 'externalId' | 'source'>, all: Activity[]): Activity | undefined {
  return all.find(b => (a.externalId && b.externalId === a.externalId && b.source === a.source)
    || (Math.abs(b.startedAt - a.startedAt) < 3 * 60e3 && Math.abs(b.duration - a.duration) <= Math.max(120, a.duration * 0.05)
      && (!a.distance || !b.distance || Math.abs(b.distance - a.distance) <= Math.max(150, a.distance * 0.03))))
}
