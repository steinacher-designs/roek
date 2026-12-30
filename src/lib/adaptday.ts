import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import type { EnduranceTarget, PlanEntry, Settings, Template, TemplateItem } from './types'
import type { Data } from './data'
import { db, patchSettings, remove } from './db'
import { moveEntry } from './plan'
import { planState } from './stats'
import { deloadWeek } from './deload'
import { dayKey, uid } from './format'
import { flag, remote } from './remote'
import { may } from './consent'
import { maxHrOf } from './energy'
import { DEFAULT_ADAPT, index, learn, muscles, propose, readiness, type Change, type Learned, type Proposal } from './adapt'

/* Übernommene Anpassungen eines Tages. Sie liegen neben Vorlage und Plan und lassen sich zurücknehmen. */
export interface AdaptLog { id: string; at: number; day: string; name: string; choice: 'take' | 'own' | 'keep'; kind: Proposal['kind'] | 'light'; title: string; changes: Change[]; why: string[]; score: number | null; templateId?: string | null; items?: TemplateItem[]; undo?: { plan?: Partial<PlanEntry>[]; deload?: Settings['deload']; asked?: number }; undone?: boolean }
const KEY = 'adapt:log'
const read = async () => ((await db.meta.get(KEY))?.value ?? []) as AdaptLog[]
const write = (l: AdaptLog[]) => db.meta.put({ id: KEY, value: l.slice(-200) })
export const adaptOn = (s: Settings) => !!s.ext.adapt && !!s.adapt?.at && flag('adapt') && may('training') && may('health')
/** Strava zählt erst, wenn die Freigabe von Strava vorliegt und der Schalter in der Verwaltung an ist */
export const stravaOk = () => remote.get().flags.adaptstrava === true
export const setAdapt = (s: Settings, p: Partial<NonNullable<Settings['adapt']>>) => patchSettings({ adapt: { ...DEFAULT_ADAPT, ...s.adapt, ...p } })

let cache: { s: unknown; a: unknown; b: unknown; c: string; k: Learned } | null = null
export function useAdapt(d: Data, pick?: { template?: Template | null; entry?: PlanEntry | null }) {
  const cfg = d.settings.adapt ?? DEFAULT_ADAPT; const on = adaptOn(d.settings); const day = dayKey(); const c = JSON.stringify(cfg) + stravaOk(); const log = useLiveQuery(read, []) ?? []
  const base = useMemo(() => {
    if (!on) return null; const ix = index({ sessions: d.sessions, activities: d.activities, body: d.body, maxHr: maxHrOf(d.settings), move: !!d.settings.ext.band && flag('band') }, cfg, stravaOk())
    const k = cache && cache.s === d.sessions && cache.a === d.activities && cache.b === d.body && cache.c === c + day ? cache.k : learn(ix, cfg, day); cache = { s: d.sessions, a: d.activities, b: d.body, c: c + day, k }
    return { ix, k, ready: readiness(ix, day, cfg, k), rec: muscles(ix, day, k) }
  }, [on, d.sessions, d.activities, d.body, d.settings.maxHr, d.settings.energy?.born, d.settings.ext.band, c, day]) // eslint-disable-line react-hooks/exhaustive-deps
  const entry = pick ? pick.entry ?? null : d.plan.filter(p => p.date === day && !p.rest && planState(p) === 'open').sort((a, b) => a.order - b.order)[0] ?? null
  const template = pick?.template ?? d.templates.find(t => t.id === entry?.templateId) ?? null
  const proposal = useMemo(() => (base && cfg.suggest ? propose(base.ix, base.ready, base.rec, d, { template, entry }, day) : null), [base, cfg.suggest, d.plan, d.templates, d.exercises, d.settings, d.location, template, entry?.id, day]) // eslint-disable-line react-hooks/exhaustive-deps
  const today = log.filter(x => x.day === day && !x.undone)
  return { on, cfg, day, log, today, entry, template, proposal, ...(base ?? { ix: null, k: null, ready: null, rec: [] }) }
}
export type AdaptState = ReturnType<typeof useAdapt>
export const forTemplate = (log: AdaptLog[], id?: string | null, day = dayKey()) => (id ? [...log].reverse().find(x => x.day === day && !x.undone && x.templateId === id && x.items) : undefined)
export const adapted = async (id: string) => forTemplate(await read(), id)

export async function take(p: Proposal, o: { entry: PlanEntry | null; template: Template | null; score: number | null; choice?: 'take' | 'own' }): Promise<() => Promise<unknown>> {
  const x: AdaptLog = { id: uid(), at: Date.now(), day: dayKey(), name: o.entry?.name ?? o.template?.name ?? '', choice: o.choice ?? 'take', kind: p.kind, title: p.title, changes: p.changes, why: p.why, score: o.score, templateId: o.template?.id ?? null, items: p.items }
  const plan: Partial<PlanEntry>[] = []; const keep = async (id: string) => { const e = await db.plan.get(id); if (e) plan.push({ id, date: e.date, movedFrom: e.movedFrom ?? null, skipped: e.skipped ?? false, endurance: e.endurance }) }
  await db.transaction('rw', db.plan, async () => {
    if (p.move) { await keep(p.move.id); if (p.move.to) await moveEntry(p.move.id, p.move.to); else await db.plan.update(p.move.id, { skipped: true, rest: false }) }
    if (p.swap) { await keep(p.swap.a); await keep(p.swap.b); const a = await db.plan.get(p.swap.a); const b = await db.plan.get(p.swap.b); if (a && b) { await moveEntry(a.id, b.date); await moveEntry(b.id, a.date) } }
    if (p.endurance && o.entry) { await keep(o.entry.id); await db.plan.update(o.entry.id, { endurance: p.endurance as EnduranceTarget }) }
  })
  if (plan.length) x.undo = { plan }
  // Eine neue Entscheidung ersetzt die vorige für dieselbe Einheit
  const l = (await read()).map(q => (q.day === x.day && q.items && q.templateId === x.templateId && !q.undone ? { ...q, undone: true } : q)); await write([...l, x]); return () => undo(x.id)
}
export async function keepPlan(p: Proposal, o: { entry: PlanEntry | null; template: Template | null; score: number | null }) { const id = uid(); await write([...(await read()), { id, at: Date.now(), day: dayKey(), name: o.entry?.name ?? o.template?.name ?? '', choice: 'keep', kind: p.kind, title: 'Original behalten', changes: [], why: p.why, score: o.score, templateId: o.template?.id ?? null }]); return () => undo(id) }
export async function takeLight(s: Settings, why: string) { const x: AdaptLog = { id: uid(), at: Date.now(), day: dayKey(), name: 'Leichte Woche', choice: 'take', kind: 'light', title: 'Leichte Woche', changes: [{ name: 'Sieben Tage', from: 'Wie geplant', to: 'Etwa 15 % weniger Gewicht, ein Satz weniger' }], why: [why], score: null, undo: { deload: s.deload ?? null, asked: s.deloadAsked } }; await patchSettings({ deload: deloadWeek(), deloadAsked: Date.now() }); await write([...(await read()), x]); return () => undo(x.id) }
/** Nur zurücknehmen, was noch so ist, wie die Anpassung es hinterlassen hat. Erledigtes bleibt erledigt. */
export async function undo(id: string) {
  const l = await read(); const x = l.find(q => q.id === id); if (!x || x.undone) return
  for (const p of x.undo?.plan ?? []) { const e = await db.plan.get(p.id!); if (e && planState(e) !== 'done') await db.plan.update(p.id!, { date: p.date, movedFrom: p.movedFrom ?? null, skipped: !!p.skipped, endurance: p.endurance }) }
  if (x.kind === 'light') await patchSettings({ deload: x.undo?.deload ?? null, deloadAsked: x.undo?.asked })
  await write(l.map(q => (q.id === id ? { ...q, undone: true } : q)))
}
/** Angaben und Auswertungen löschen und die Einwilligung zurücknehmen. Trainings bleiben. */
export async function forgetAdapt(o: { garmin: boolean }) {
  const keys = ['c:sq', 'c:feel', 'c:mot', 'c:areas', 'c:pain', 'c:hurt', 'c:sleep', 'c:energy', 'c:sore', 'score', 'stress', 'bb', ...(o.garmin ? ['sleep', 'hrv', 'rhr'] : [])]
  for (const b of await db.body.where('key').anyOf(keys).toArray()) await remove('body', b.id)
  await db.meta.delete(KEY); await db.sessions.filter(s => !!s.adapt).modify(s => { s.adapt = s.adapt?.ease ? { id: '', score: null, ease: true } : null }); cache = null
  const s = await db.settings.get('main'); if (s) await patchSettings({ adapt: null, ext: { ...s.ext, adapt: false } })
}
/** Werte und Tagebuch aus RØK Band */
export const VITAL = ['bed', 'wake', 'eff', 'amin', 'nap', 'j:coffee', 'j:alcohol', 'j:stress', 'j:food', 'j:water']
const HEALTH = [...VITAL, 'c:sq', 'c:feel', 'c:mot', 'c:areas', 'c:pain', 'c:hurt', 'c:sleep', 'c:energy', 'c:sore', 'score', 'stress', 'bb', 'sleep', 'hrv', 'rhr', 'steps', 'kcal']
const health = async () => [...(await db.body.where('key').anyOf(HEALTH).toArray()), ...(await db.body.where('key').startsWith('j:own:').toArray())]
export const hasHealth = async () => (await health()).length > 0
/** Alle Gesundheits- und Regenerationswerte löschen, auch in der Sicherung */
export async function forgetHealth() { await forgetAdapt({ garmin: true }); for (const b of await health()) await remove('body', b.id); await db.meta.where('id').startsWith('bandday:').delete() }
export const painToday = (d: Pick<Data, 'body'>, day = dayKey()) => d.body.some(b => b.id === `c:pain:${day}` && b.value === 1)
