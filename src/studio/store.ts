import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import type { Exercise, Settings, Template, TemplateItem } from '../lib/types'
import { db, patchSettings, remove, STUDIO_TABLES } from '../lib/db'
import { addDays, dayKey, uid, weekStart } from '../lib/format'
import { useData, type Data } from '../lib/data'
import { flag } from '../lib/remote'
import { may } from '../lib/consent'
import { download } from '../lib/backup'
import { routineSec } from '../lib/routine'
import { moveById, ROUTINES, stepOf } from '../data/moves'
import { LIBRARY } from '../data/exercises'
import { cfgOf, gearOf, minutesOf, musclesOf, phaseAt, progress, setsIn, type Card, type Collection, type Cover, type CoverRow, type Doc, type Done, type ExInfo, type Origin, type PDay, type Program, type Run, type StudioCfg, type Taste } from './model'
import { ORIG, ORIGINALS } from './originals'
import { rowKey } from './cover'
import { dropDoc, dropsNow, useDrops } from './drops'
import { netCached, type NetCard } from './net'

export const studioOn = (s: Settings) => !!s.ext.studio && flag('studio')
/** Gemeinschaft ist eine eigene Entscheidung innerhalb von Studio */
export const socialOn = (s: Settings) => studioOn(s) && cfgOf(s.studio).community && flag('studiosocial')
export const setCfg = async (p: Partial<StudioCfg>) => { const s = await db.settings.get('main'); return patchSettings({ studio: { ...cfgOf(s?.studio), ...p } }) }
const LIB = new Map(LIBRARY.map(e => [e.id, e]))
export const exInfo = (m: Map<string, Exercise>) => (id: string): ExInfo | undefined => m.get(id) ?? LIB.get(id)
const RT = new Map(ROUTINES.map(r => [r.id, r]))
export const stepsOf = (d: PDay) => (d.steps ?? []).flatMap(([m, n], i) => { const x = moveById.get(m); return x ? [stepOf({ ...x, amount: n }, `${d.id}-${i}`)] : [] })
export const dayMin = (d: PDay) => minutesOf({ days: [d] } as Doc, x => routineSec({ steps: stepsOf(x) }), id => routineSec(id ? RT.get(id) : null))
export const docMin = (d: Doc) => minutesOf(d, x => routineSec({ steps: stepsOf(x) }), id => routineSec(id ? RT.get(id) : null))
export const cardOf = (id: string, doc: Doc, get: (id: string) => ExInfo | undefined): Card => ({ id, doc, min: docMin(doc), muscles: musclesOf(doc, get), gear: gearOf(doc, get) })

/** Alles, was die Oberfläche über ein Programm wissen muss, egal woher es kommt */
export interface Item { id: string; kind: 'original' | 'drop' | 'own' | 'remix' | 'saved' | 'net'; doc: Doc; by: string; byId?: string | null; origin?: Origin | null; cover?: Cover | null; pic?: string | null; path?: string | null; row?: Program; key: string; tags?: string[]; at?: number; net?: NetCard }
export function useStudio() {
  const d = useData(); const cfg = useMemo(() => cfgOf(d.settings.studio), [d.settings.studio]); const drops = useDrops()
  const rows = useLiveQuery(async () => ({ programs: await db.programs.toArray(), covers: await db.covers.toArray(), cols: await db.collections.toArray(), runs: await db.runs.toArray() }))
  return useMemo(() => {
    const get = exInfo(d.exercises); const covers = new Map((rows?.covers ?? []).map(c => [c.id, c])); const own = (rows?.programs ?? []).filter(p => !p.archived)
    const items = new Map<string, Item>(); for (const o of ORIGINALS) items.set(o.id, { id: o.id, kind: 'original', doc: o.doc, by: 'RØK Originals', cover: o.cover, key: o.id, tags: o.tags, at: Date.parse(o.at) })
    for (const x of drops) for (const p of x.doc.programs ?? []) items.set(p.id, { id: p.id, kind: 'drop', doc: p.doc, by: 'RØK', cover: p.cover, key: `${p.id}:${x.changed}`, at: Date.parse(x.at) })
    for (const p of own) { const c = p.cover ? covers.get(p.cover) : null; const o = p.origin ? items.get(p.origin.id) : null; items.set(p.id, { id: p.id, kind: p.kind, doc: p.doc, by: p.kind === 'saved' ? p.origin?.by ?? '' : 'Von dir', byId: p.origin?.byId, origin: p.origin, cover: c?.doc ?? (p.pic ? null : o?.cover ?? null), pic: c ? null : p.pic, row: p, key: c ? rowKey(c) : p.pic ? `${p.id}:p` : o?.key ?? p.id, at: p.created }) }
    return { d, cfg, get, ready: !!rows, items, covers, own, cols: [...(rows?.cols ?? [])].sort((a, b) => (b.opened ?? b.created) - (a.opened ?? a.created)), runs: rows?.runs ?? [], drops }
  }, [d, cfg, rows, drops])
}
export type Studio = ReturnType<typeof useStudio>
/** Eintrag finden: am Gerät, im Drop oder zuletzt geladen */
export function itemOf(s: Pick<Studio, 'items' | 'own'>, id: string): Item | null {
  const i = s.items.get(id) ?? [...s.items.values()].find(x => x.row?.kind === 'saved' && x.origin?.id === id); if (i) return i; const n = netCached(id); return n?.doc ? netItem(n as NetCard & { doc: Doc }) : null
}
export const netItem = (n: NetCard & { doc?: Doc }): Item => ({ id: n.id, kind: 'net', doc: n.doc ?? { name: n.name, desc: n.info.desc, goal: n.info.goal, level: n.info.level, place: n.info.place, weeks: n.info.weeks, days: [], phases: [], color: n.info.color }, by: n.by?.name ?? '', byId: n.by?.id, origin: n.origin, path: n.cover, key: `${n.id}:${n.v}`, net: n, at: Date.parse(n.at) })

/* ---------- Speichern, Remix, Löschen ---------- */
export const refOf = (i: Item) => (i.kind === 'saved' || i.kind === 'remix' ? i.origin?.id ?? i.id : i.row?.pub?.id ?? i.id)
export const savedRow = (s: Pick<Studio, 'own'>, i: Item) => s.own.find(p => p.kind === 'saved' && p.origin?.id === (i.kind === 'saved' ? i.origin?.id : i.id))
/** Kopie des jetzigen Stands. Spätere Änderungen des Originals kommen nur auf Wunsch dazu. */
export async function saveItem(i: Item, pic: string | null) { const p: Program = { id: uid(), kind: 'saved', doc: structuredClone(i.doc), origin: { id: i.id, v: i.net?.v ?? 1, name: i.doc.name, by: i.by, byId: i.byId }, created: Date.now(), pic }; await db.programs.add(p); return p }
export async function makeProgram(doc: Doc, o: { kind: 'own' | 'remix'; origin?: Origin | null; cover?: Cover | null; pic?: string | null }) { const id = uid(); let cover: string | null = null; if (o.cover) { cover = uid(); await db.covers.add({ id: cover, doc: o.cover, created: Date.now(), name: doc.name }) } const p: Program = { id, kind: o.kind, doc, origin: o.origin ?? null, cover, pic: o.pic ?? null, created: Date.now() }; await db.programs.add(p); return p }
export async function dropProgram(p: Program) { const u = await remove('programs', p.id); const c = p.cover && !(await db.runs.where('id').above('').filter(r => r.cover === p.cover).count()) ? await remove('covers', p.cover) : null; return async () => { await u(); await c?.() } }
export async function putCover(id: string, doc: Cover, name?: string) { const o = await db.covers.get(id); await db.covers.put({ id, doc, created: o?.created ?? Date.now(), name: name ?? o?.name, own: true } satisfies CoverRow) }
export const tplCover = (id: string) => `tpl:${id}`

/* ---------- Trainingsvorlagen aus einem Programm ---------- */
export function itemsFor(d: PDay, doc: Doc, week: number): TemplateItem[] {
  const p = doc.phases[phaseAt(doc, week)]; const g = new Map<string, string>()
  return d.items.map((i, k) => { const main = k === 0 && !i.sec ? p?.main : undefined; const n = setsIn(i.sets, p); if (i.ss && !g.has(i.ss)) g.set(i.ss, uid()); return { id: uid(), exerciseId: i.ex, superset: i.ss ? g.get(i.ss)! : null, rest: i.rest, note: i.note, sets: Array.from({ length: n }, () => ({ id: uid(), type: 'A' as const, repMin: i.sec ? null : main?.[0] ?? i.lo, repMax: i.sec ? null : main?.[1] ?? i.hi, time: i.sec ?? null })) } })
}
/** Eigene Übungen anderer Personen anlegen, damit nichts fehlt */
async function ensure(doc: Doc) { for (const i of doc.days.flatMap(x => x.items)) if (i.def && !(await db.exercises.get(i.ex))) { const same = (await db.exercises.toArray()).find(e => e.de.toLowerCase() === i.def!.de.toLowerCase()); if (same) i.ex = same.id; else await db.exercises.add({ id: i.ex, ...i.def, kind: i.def.kind as Exercise['kind'], desc: '', custom: true }) } }
const template = (d: PDay, doc: Doc, order: number, id = uid()): Template => { const get = exInfo(new Map()); return d.steps ? { id, name: d.name, color: doc.color, sport: 'other', desc: doc.name, muscles: [], items: [], order, role: 'mob', steps: stepsOf(d) } : { id, name: d.name, color: doc.color, sport: 'strength', desc: doc.name, muscles: [...new Set(d.items.flatMap(i => get(i.ex)?.primary ?? i.def?.primary ?? []))].slice(0, 4), items: itemsFor(d, doc, 1), order, warmId: d.warm ?? null, coolId: d.cool ?? null } }
export interface StartOpts { days: number[]; from: string; plan: boolean; weights: Map<string, string> }
/** Programm beginnen: legt gewöhnliche Vorlagen und auf Wunsch Planeinträge an. Damit läuft es auch bei ausgeschaltetem Studio weiter. */
export async function startRun(i: Item, o: StartOpts, pic: string | null): Promise<Run> {
  const doc = structuredClone(i.doc); await ensure(doc); const tpl: Record<string, string> = {}; const run: Run = { id: uid(), ref: refOf(i), name: doc.name, doc, at: Date.now(), tpl, status: 'on', planned: o.plan, phase: 0, cover: i.row?.cover ?? (i.kind === 'drop' && i.cover ? uid() : null), pic: i.row?.cover ? null : pic, origin: i.origin ?? null }
  await db.transaction('rw', [db.templates, db.plan, db.runs, db.settings, db.covers], async () => {
    // Veröffentlichungen können zurückgezogen werden, das Cover soll beim laufenden Programm trotzdem bleiben
    if (i.kind === 'drop' && i.cover && run.cover && !i.row?.cover) await db.covers.add({ id: run.cover, doc: i.cover, created: Date.now(), name: doc.name })
    let order = Math.max(0, ...(await db.templates.toArray()).map(t => t.order)); for (const d of doc.days) { const t = template(d, doc, ++order); for (const x of t.items) { const n = o.weights.get(x.exerciseId); if (n) x.note = [n, x.note].filter(Boolean).join('. ') } tpl[d.id] = t.id; await db.templates.add(t) }
    // Bereits vergangene Wochentage der ersten Woche entfallen, dafür verlängert sich der Zeitraum nicht: Der Fortschritt zählt Einheiten, nicht Kalenderwochen.
    if (o.plan) { const mon = weekStart(o.from); const slots: string[] = []; for (let w = 0; slots.length < doc.weeks * doc.days.length && w < doc.weeks + 2; w++) for (const k of [...o.days].sort((a, b) => a - b)) { const day = addDays(mon, w * 7 + k); if (day >= o.from && slots.length < doc.weeks * doc.days.length) slots.push(day) }
      await db.plan.bulkAdd(slots.map((date, n) => { const d = doc.days[n % doc.days.length]; return { id: uid(), date, order: 0, templateId: tpl[d.id], name: d.name, color: doc.color, sport: d.steps ? 'other' as const : 'strength' as const } })) }
    await db.runs.add(run)
  }); return run
}
export const doneOf = (d: Pick<Data, 'sessions' | 'activities'>): Done[] => [...d.sessions.filter(s => s.templateId && s.duration > 0).map(s => ({ tpl: s.templateId!, at: s.startedAt, id: s.id })), ...d.activities.filter(a => a.templateId).map(a => ({ tpl: a.templateId!, at: a.startedAt, id: a.id }))]
export const progressOf = (r: Run, d: Pick<Data, 'sessions' | 'activities'>) => progress(r, doneOf(d))
/** Sätze und Wiederholungen an die Phase anpassen. Vorlagen, die du selbst verändert hast, bleiben unangetastet. */
export async function tune(d: Pick<Data, 'sessions' | 'activities' | 'templates'>) {
  for (const r of await db.runs.where('status').equals('on').toArray()) {
    const p = progressOf(r, d); if (p.done >= p.total) { await endRun(r, 'done'); continue } const n = phaseAt(r.doc, p.week); if (n === (r.phase ?? 0)) continue; const from = (r.doc.phases[(r.phase ?? 0) - 1]?.to ?? 0) + 1
    for (const x of r.doc.days) { if (x.steps) continue; const t = await db.templates.get(r.tpl[x.id]); if (!t) continue; const shape = (l: TemplateItem[]) => JSON.stringify(l.map(i => [i.exerciseId, i.rest ?? null, i.sets.map(s => [s.type, s.repMin ?? null, s.repMax ?? null, s.time ?? null, s.weight ?? null])])); const was = itemsFor(x, r.doc, from); if (shape(was) !== shape(t.items)) continue; const now = itemsFor(x, r.doc, p.week); await db.templates.update(t.id, { items: now.map((i, k) => ({ ...i, note: t.items[k]?.note })) }) }
    await db.runs.update(r.id, { phase: n })
  }
}
/** Beenden: offene Planeinträge entfernen, Vorlagen ins Archiv. Alle Trainings bleiben. */
export async function endRun(r: Run, status: 'done' | 'stop') {
  const t = dayKey(); const ids = new Set(Object.values(r.tpl)); for (const e of await db.plan.filter(x => !!x.templateId && ids.has(x.templateId) && x.date >= t && !x.sessionId && !x.activityId).toArray()) await remove('plan', e.id)
  for (const id of ids) if (await db.templates.get(id)) await db.templates.update(id, { archived: true }); await db.runs.update(r.id, { status, end: Date.now() })
}
/** Planeintrag des heutigen Tages, damit das Training im Wochenplan abgehakt wird */
export const planFor = (d: Data, tpl: string) => d.plan.find(p => p.templateId === tpl && p.date === dayKey() && !p.sessionId && !p.activityId)?.id ?? null

/* ---------- Geschmack ---------- */
const LV: [RegExp, number][] = [[/anf|einst|neu/i, 1], [/mittel|fortgeschr|erfahr/i, 2], [/profi|sehr/i, 3]]
export const mayMix = (c: StudioCfg) => c.mix && may('training')
export function tasteOf(s: Studio): Taste {
  const { d } = s; const l = [...d.sessions].sort((a, b) => b.startedAt - a.startedAt).slice(0, 20); const m = new Map<string, number>(); l.forEach(x => x.exercises.forEach(e => m.set(e.primary, (m.get(e.primary) ?? 0) + e.sets.filter(y => y.done).length))); const dur = l.map(x => x.duration / 60).filter(x => x > 10).sort((a, b) => a - b)
  return { goal: d.settings.goal, level: LV.find(([r]) => r.test(d.settings.experience))?.[1] ?? 0, gear: new Set(d.settings.equipment), days: d.settings.daysPerWeek, minutes: dur.length >= 3 ? Math.round(dur[Math.floor(dur.length / 2)]) : null, muscles: [...m].sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]), saved: new Set(s.own.flatMap(p => p.origin?.id ?? [])), done: new Set(s.runs.filter(r => r.status !== 'stop').map(r => r.ref)) }
}

/* ---------- Sammlungen ---------- */
export const newCollection = async (name: string, desc = '', items: Collection['items'] = []) => { const c: Collection = { id: uid(), name, desc, items, created: Date.now(), opened: Date.now() }; await db.collections.add(c); return c }
export async function addTo(c: Collection, x: Omit<Collection['items'][0], 'id' | 'at'>) { const n = await db.collections.get(c.id); if (!n || n.items.some(i => i.k === x.k && i.ref === x.ref)) return false; await db.collections.update(c.id, { items: [...n.items, { ...x, id: uid(), at: Date.now() }] }); return true }

/* ---------- Export und Löschen ---------- */
export async function exportStudio() { const o: Record<string, unknown> = {}; for (const t of STUDIO_TABLES) o[t] = await db.table(t).toArray(); const s = await db.settings.get('main'); download(`roek-studio-${dayKey()}.json`, JSON.stringify({ app: 'roek-studio', createdAt: new Date().toISOString(), settings: s?.studio ?? null, tables: o }), 'application/json') }
/** Programme, Cover und Sammlungen endgültig löschen, auch in der Sicherung. Trainings, Vorlagen und Plan bleiben. */
export async function wipeStudio() {
  const now = Date.now(); await db.transaction('rw', [...STUDIO_TABLES.map(t => db.table(t)), db.tombstones, db.settings, db.meta], async () => {
    for (const t of STUDIO_TABLES) { const ids = await db.table(t).toCollection().primaryKeys() as string[]; await db.tombstones.bulkPut(ids.map(id => ({ id: `${t}:${id}`, tbl: t, row: id, at: now }))); await db.table(t).clear() }
    const s = await db.settings.get('main'); await db.settings.update('main', { studio: null, ext: { ...s!.ext, studio: false } }); await db.meta.bulkDelete((await db.meta.toCollection().primaryKeys()).filter(k => String(k).startsWith('studio:')))
  }); if ('caches' in globalThis) await caches.delete('roek-studio').catch(() => {})
}
export { dropDoc, dropsNow, ORIG }
