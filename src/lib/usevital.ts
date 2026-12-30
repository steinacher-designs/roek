import { useMemo } from 'react'
import type { BodyEntry } from './types'
import type { Data } from './data'
import { DEFAULT_ADAPT, index, readiness, type Index, type Ready } from './adapt'
import { adaptOn, stravaOk, useAdapt } from './adaptday'
import { maxHrOf } from './energy'
import { dayKey } from './format'
import { strain, vitalCfg, type Strain } from './vital'
import { planState } from './stats'

/** Erholung und Belastung für heute. Ist ADAPT eingeschaltet, kommt die Zahl von dort, sonst aus derselben Rechnung mit Grundeinstellung. */
export function useVital(d: Data, demo?: BodyEntry[] | null) {
  const a = useAdapt(d); const day = dayKey(); const cfg = d.settings.adapt ?? DEFAULT_ADAPT; const v = vitalCfg(d.settings); const body = demo ?? d.body; const own = !!demo || !adaptOn(d.settings) || !a.ix
  const base = useMemo((): { ix: Index; ready: Ready } | null => { if (!own) return null; const ix = index({ sessions: d.sessions, activities: d.activities, body, maxHr: maxHrOf(d.settings), move: true }, cfg, stravaOk()); return { ix, ready: readiness(ix, day, cfg, null) } }, [own, d.sessions, d.activities, body, d.settings.maxHr, d.settings.energy?.born, JSON.stringify(cfg), day]) // eslint-disable-line react-hooks/exhaustive-deps
  const ix = base?.ix ?? a.ix!; const ready = base?.ready ?? a.ready!; const st: Strain = useMemo(() => strain(ix, day, ready), [ix, day, ready])
  const open = d.plan.filter(p => p.date === day && !p.rest && planState(p) === 'open').sort((x, y) => x.order - y.order)[0]; const done = d.sessions.some(s => dayKey(s.startedAt) === day) || d.activities.some(x => x.day === day)
  return { day, ix, ready, strain: st, cfg, v, body, demo: !!demo, k: own ? null : a.k, planned: open?.name ?? null, done }
}
export type Vital = ReturnType<typeof useVital>
