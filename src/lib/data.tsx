import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import type { Activity, Award, Benchmark, BodyEntry, Break, Exercise, Location, PlanEntry, Recurring, Session, Settings, Template, WarmupTemplate, WeekGoal } from './types'
import type { Ctx } from './active'
import { setUnit, setUnits, weekId } from './format'
import { resolveUnits } from './units'
import { goalFor } from './stats'
import { syncAwards, type Facts } from './awards'
import type { Award as A } from './types'

export interface Data extends Ctx {
  settings: Settings; sessions: Session[]; activities: Activity[]; exercises: Map<string, Exercise>; exList: Exercise[]; templates: Template[]; routines: Template[]; routine: (id?: string | null) => Template | undefined; warmups: WarmupTemplate[]
  plan: PlanEntry[]; recurring: Recurring[]; weekGoals: WeekGoal[]; breaks: Break[]; benchmarks: Benchmark[]; awards: Award[]; body: BodyEntry[]; locations: Location[]; location: Location | null
  bodyWeight: number | null
  goal: (monday: string) => number
}
const C = createContext<Data | null>(null)
export const useData = () => useContext(C)!
export function DataProvider({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const settings = useLiveQuery(() => db.settings.get('main')); const sessions = useLiveQuery(() => db.sessions.where('status').equals('done').toArray()); const activities = useLiveQuery(() => db.activities.toArray())
  const exList = useLiveQuery(() => db.exercises.toArray()); const templates = useLiveQuery(() => db.templates.orderBy('order').toArray()); const plan = useLiveQuery(() => db.plan.toArray())
  const rest = useLiveQuery(async () => ({ warmups: await db.warmups.toArray(), recurring: await db.recurring.toArray(), weekGoals: await db.weekGoals.toArray(), breaks: await db.breaks.toArray(), benchmarks: await db.benchmarks.toArray(), awards: await db.awards.toArray(), body: await db.body.orderBy('date').toArray(), locations: await db.locations.toArray() }))
  const exercises = useMemo(() => new Map((exList ?? []).map(e => [e.id, e])), [exList])
  const v = useMemo<Data | null>(() => {
    if (!settings || !sessions || !activities || !exList?.length || !templates || !plan || !rest) return null
    setUnit(settings.unit); setUnits(resolveUnits(exList, rest.locations.find(l => l.id === settings.locationId)))
    const w = rest.body.filter(b => b.key === 'weight')
    return { settings, sessions, activities, exercises, exList, templates: templates.filter(t => !t.role), routines: templates.filter(t => t.role), routine: id => (id ? templates.find(t => t.id === id && t.role) : undefined), plan: plan.filter(p => !p.skipped), ...rest, location: rest.locations.find(l => l.id === settings.locationId) ?? null, bodyWeight: w.length ? w[w.length - 1].value : null, goal: m => goalFor(rest.weekGoals, weekId(m), settings) }
  }, [settings, sessions, activities, exercises, exList, templates, plan, rest])
  return v ? <C.Provider value={v}>{children}</C.Provider> : <>{fallback}</>
}
/** Auszeichnungen mit dem aktuellen Datenbestand abgleichen */
export async function checkAwards(): Promise<A[]> {
  const [settings, sessions, activities, plan, benchmarks, goals] = await Promise.all([db.settings.get('main'), db.sessions.toArray(), db.activities.toArray(), db.plan.toArray(), db.benchmarks.toArray(), db.weekGoals.toArray()])
  // Dauerhafte Auszeichnungen beruhen nicht auf Strava-Daten, weil RØK diese nur kurz behalten darf
  const f: Facts = { sessions, activities: activities.filter(a => a.source !== 'strava'), plan, benchmarks, exercises: new Map(), weekGoal: m => goalFor(goals, weekId(m), settings!) }
  return syncAwards(f)
}
