import { useSyncExternalStore } from 'react'
import type { Exercise, Location, Session, SessionExercise, Settings, Template, TemplateItem, WarmupConfig, WSet } from './types'
import { MIRROR, db } from './db'
import { fitLoad, smartTip, stepFor, usesBar, type Tip } from './smart'
import { uid } from './format'
import { deloading } from './deload'
import { may } from './consent'
import { buildWarmup, isWork, pctFrom, r2, recalcWarmup, resolveRef, restLeft, typeIndex } from './calc'
import { arm, closeFlow, expand, flowLeft, flowOf } from './routine'
import { exercisePoints, ghosts, ghostSet, maxesOf } from './stats'

/* ---------- Reine Funktionen ---------- */
export interface Ctx { settings: Settings; location?: Location | null; sessions: Session[]; exercises: Map<string, Exercise> }

export { usesBar, stepFor }
export function refFor(ex: Exercise | undefined, sessions: Session[]) {
  if (!ex) return { value: null, source: 'manual' as const, maxes: { rm1: null, e1rm: null, max: null } }
  const maxes = maxesOf(exercisePoints(sessions, ex.id))
  return { ...resolveRef(ex, maxes), maxes }
}
/** Bezug fürs Aufwärmen: das festgelegte Maximalgewicht, sonst das Arbeitsgewicht vom letzten Mal */
export function warmBase(ex: Exercise, c: Ctx): { value: number | null; from: 'max' | 'work' | null } {
  const r = refFor(ex, c.sessions).value; if (r) return { value: r, from: 'max' }
  const w = Math.max(0, ...(ghosts(c.sessions, ex.id)[0]?.ex.sets.filter(s => s.done && isWork(s)).map(s => s.weight ?? 0) ?? [])); return w ? { value: w, from: 'work' } : { value: null, from: null }
}
export function warmSets(ex: Exercise, c: Ctx, cfg: WarmupConfig = ex.warmup!): WSet[] {
  const b = warmBase(ex, c).value; const l = buildWarmup({ ...cfg, enabled: true }, b, stepFor(ex, c), c.settings.rounding)
  return cfg.round ? l.map(s => (s.weight == null ? s : { ...s, weight: fitLoad(ex, (b! * s.pct!) / 100, c) })) : l
}
/** Ist die Muskelgruppe durch frühere Übungen warm, genügt der letzte Aufwärmsatz */
export function easeWarmups(list: SessionExercise[]): SessionExercise[] {
  const seen = new Set<string>()
  return list.map(e => {
    const w = e.sets.filter(s => s.type === 'W' && s.auto && !s.done); const was = seen.has(e.primary); if (e.sets.some(isWork)) seen.add(e.primary)
    return was && w.length > 1 ? { ...e, warmed: e.primary, sets: e.sets.filter(s => !w.includes(s) || s === w[w.length - 1]) } : e
  })
}
export function makeExercise(ex: Exercise, c: Ctx, item?: TemplateItem): SessionExercise {
  const ref = refFor(ex, c.sessions).value
  const from: WSet[] = item?.sets.length
    ? item.sets.map(s => {
      const calc = s.pct && ref ? fitLoad(ex, (ref * s.pct) / 100, c) : null
      const weight = s.weight ?? calc
      return { id: uid(), type: s.type, done: false, weight, reps: null, time: s.time ?? null, dist: s.dist ?? null, suggested: weight != null, pct: s.pct ?? null, ref: s.pct ? ref : null, auto: !!s.pct && s.weight == null, rest: s.rest ?? null, repMin: s.repMin || null, repMax: s.repMax || null }
    })
    : Array.from({ length: c.settings.defaultSets }, () => ({ id: uid(), type: 'A' as const, done: false, weight: null, reps: null }))
  const ownWarm = from.some(s => s.type === 'W')
  const warm = !ownWarm && ex.warmup?.enabled && ex.kind === 'weight' ? warmSets(ex, c) : []
  return { id: uid(), exerciseId: ex.id, name: ex.de, kind: ex.kind, unilateral: ex.unilateral, primary: ex.primary, secondary: ex.secondary, equipment: ex.equipment, superset: item?.superset ?? null, note: item?.note ?? '', rest: item?.rest ?? null, sets: [...warm, ...from] }
}
export function makeSession(c: Ctx, o: { template?: Template; planId?: string | null; name?: string; color?: string; repeat?: Session; bodyWeight?: number | null; at?: number; shortened?: number | null; warm?: Template | null }): Session {
  const base: Session = {
    id: uid(), status: 'active', sport: o.template?.sport ?? 'strength', templateId: o.template?.id ?? o.repeat?.templateId ?? null, planId: o.planId ?? null,
    name: o.template?.name ?? o.repeat?.name ?? o.name ?? 'Freies Training', color: o.template?.color ?? o.repeat?.color ?? o.color ?? '#7C7466',
    startedAt: o.at ?? Date.now(), pausedMs: 0, duration: 0, exercises: [], locationId: c.location?.id ?? null, bodyWeight: o.bodyWeight ?? null, source: 'app', laps: [], endurance: o.template?.endurance,
  }
  if (o.template) base.exercises = easeWarmups(o.template.items.flatMap(i => { const ex = c.exercises.get(i.exerciseId); return ex ? [makeExercise(ex, c, i)] : [] }))
  if (o.shortened) base.shortened = o.shortened
  // Leichte Woche: ab drei Arbeitssätzen einer weniger
  if (deloading(c.settings) && base.sport === 'strength') { base.deload = true; base.exercises = base.exercises.map(e => { const a = e.sets.filter(x => x.type === 'A'); return a.length >= 3 ? { ...e, sets: e.sets.filter(x => x !== a[a.length - 1]) } : e }) }
  if (o.repeat) base.exercises = o.repeat.exercises.map(e => ({
    ...structuredClone(e), id: uid(), ghostId: o.repeat!.id,
    sets: e.sets.filter(s => s.done).map(s => ({ id: uid(), type: s.type, done: false, weight: s.weight, reps: s.reps, time: s.time, dist: s.dist, pct: s.pct, ref: s.ref, rest: s.rest, suggested: true })),
  }))
  base.focus = base.exercises[0]?.id ?? null
  // Mit hinterlegtem Aufwärmprogramm beginnt das Training direkt damit
  if (o.warm?.steps?.length) { base.flow = flowOf(o.warm, o.template?.role ? 'mob' : 'warm'); arm(base.flow) }
  if (o.template?.coolId) base.coolId = o.template.coolId
  return base
}
/** Pausenzeit in Sekunden. Reihenfolge: Satz, Übung in der Vorlage, Übung, Satztyp. */
export function restSeconds(set: WSet, sx: SessionExercise, ex: Exercise | undefined, st: Settings, ref: number | null): number {
  if (set.rest != null) return set.rest
  if (set.type === 'W' || set.type === 'D') return st.rest[set.type]
  if (sx.rest != null) return sx.rest
  if (ex?.rest != null) return ex.rest
  if (set.type === 'A' && ref && set.weight && pctFrom(ref, set.weight) >= st.heavyPct) return st.rest.H
  return st.rest[set.type]
}
/** Nächste Übung nach Abschluss eines Satzes, inklusive Wechsel im Supersatz */
export function nextFocus(s: Session, exId: string): { focus: string; superset: boolean } {
  const i = s.exercises.findIndex(e => e.id === exId); const cur = s.exercises[i]
  if (cur.superset) {
    const grp = s.exercises.filter(e => e.superset === cur.superset); const k = grp.indexOf(cur)
    const doneOf = (e: SessionExercise) => e.sets.filter(x => x.done && isWork(x)).length
    const after = grp.slice(k + 1).find(e => e.sets.some(x => !x.done) && doneOf(e) < doneOf(cur))
    if (after) return { focus: after.id, superset: true }
    const first = grp.find(e => e.sets.some(x => !x.done))
    if (first) return { focus: first.id, superset: false }
  }
  if (cur.sets.some(x => !x.done)) return { focus: exId, superset: false }
  const rest = [...s.exercises.slice(i + 1), ...s.exercises.slice(0, i)].find(e => e.sets.some(x => !x.done))
  return { focus: rest?.id ?? exId, superset: false }
}
/** Nach dem Umsortieren: Ein Supersatz besteht nur aus direkt aufeinanderfolgenden Übungen */
export function tidySupersets<T extends { superset?: string | null }>(list: T[]): T[] {
  const seen = new Set<string>(); const out: T[] = []
  for (let i = 0; i < list.length;) {
    const g = list[i].superset; let j = i + 1
    if (g) while (j < list.length && list[j].superset === g) j++
    const keep = !!g && j - i > 1 && !seen.has(g); if (keep) seen.add(g)
    for (; i < j; i++) out.push(keep || !g ? list[i] : { ...list[i], superset: null })
  }
  return out
}
export const setReady = (s: WSet, kind: SessionExercise['kind']) =>
  kind === 'time' ? !!s.time : kind === 'distance' ? !!s.dist : kind === 'weight' ? s.weight != null && !!s.reps : !!s.reps
/** Offene Sätze mit den Werten des Vergleichstrainings vorbelegen. Nichts davon gilt als absolviert. */
export function fillFromGhost(sx: SessionExercise, g: ReturnType<typeof ghosts>[number] | undefined): SessionExercise {
  if (!g) return sx
  return { ...sx, sets: sx.sets.map((s, i) => { const p = ghostSet(g, s.type, typeIndex(sx.sets, i)); return s.done || !p ? s : { ...s, weight: p.weight, reps: p.reps, time: p.time, dist: p.dist, suggested: true, auto: false, pct: s.pct, ref: s.ref } }) }
}

/* ---------- Speicher der laufenden Einheit ---------- */
let cur: Session | null = null
let ready = false
const subs = new Set<() => void>()
const emit = () => subs.forEach(f => f())
let queue: Promise<unknown> = Promise.resolve()
// Zusätzliche Sofortkopie: IndexedDB schreibt asynchron, localStorage nicht. So überlebt auch die letzte Ziffer vor einem Absturz.
const mirror = (s: Session | null) => { try { if (s) localStorage.setItem(MIRROR, JSON.stringify({ at: Date.now(), s })); else localStorage.removeItem(MIRROR) } catch { /* Speicher gesperrt oder voll, IndexedDB bleibt maßgeblich */ } }
const readMirror = (): { at: number; s: Session } | null => { try { const m = JSON.parse(localStorage.getItem(MIRROR) ?? 'null'); return m?.s?.id && m.s.status === 'active' ? m : null } catch { return null } }
const write = (s: Session) => { const c = structuredClone(s); if (s.status === 'active') mirror(c); queue = queue.then(() => db.sessions.put(c)).catch(e => console.error('Speichern fehlgeschlagen', e)); return queue }
// Beim Tippen zuerst zeichnen, dann speichern. Spätestens nach 80 ms, beim Verlassen der App sofort.
let due: number | undefined
const flushNow = () => { if (due == null) return; clearTimeout(due); due = undefined; if (cur) void write(cur) }
const later = () => { due ??= window.setTimeout(flushNow, 80) }
const persist = (s: Session) => { clearTimeout(due); due = undefined; return write(s) }
if (typeof document !== 'undefined') { document.addEventListener('visibilitychange', () => { if (document.hidden) flushNow() }); window.addEventListener('pagehide', flushNow) }

const equal = (a: unknown, b: unknown): boolean => {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false
  const k = Object.keys(a); return k.length === Object.keys(b).length && k.every(x => equal((a as Record<string, unknown>)[x], (b as Record<string, unknown>)[x]))
}
/** Unveränderte Übungen behalten ihr Objekt. So zeichnet eine Ziffer nur die eigene Übung neu, nicht das ganze Training. */
const share = (old: Session, n: Session) => { const m = new Map(old.exercises.map(e => [e.id, e])); n.exercises = n.exercises.map(e => { const o = m.get(e.id); return o && equal(o, e) ? o : e }); return n }

type Watch = (what: 'start' | 'done' | 'abort', s: Session) => void
let watch: Watch | null = null
export const active = {
  /** Meldet Beginn, Ende und Abbruch, zum Beispiel für die freiwillige Statistik */
  watch(f: Watch) { watch = f },
  get: () => cur,
  ready: () => ready,
  subscribe: (f: () => void) => { subs.add(f); return () => { subs.delete(f) } },
  async load() {
    cur = (await db.sessions.where('status').equals('active').first()) ?? null
    const m = readMirror()
    if (m && (cur ? cur.id === m.s.id && m.at >= (cur.updatedAt ?? 0) - 50 : !(await db.sessions.get(m.s.id)))) { cur = m.s; await db.sessions.put(structuredClone(m.s)) } else if (m) mirror(null)
    ready = true; emit()
  },
  async start(s: Session) { cur = s; emit(); watch?.('start', s); await persist(s) },
  update(fn: (s: Session) => void) { if (!cur) return; const n = structuredClone(cur); fn(n); cur = share(cur, n); emit(); later() },
  ex(id: string, fn: (e: SessionExercise, s: Session) => void) { active.update(s => { const e = s.exercises.find(x => x.id === id); if (e) fn(e, s) }) },
  set(exId: string, setId: string, fn: (x: WSet, e: SessionExercise, s: Session) => void) { active.ex(exId, (e, s) => { const x = e.sets.find(y => y.id === setId); if (x) fn(x, e, s) }) },
  flush: () => { flushNow(); return queue },
  pause() { active.update(s => { if (!s.pausedAt) { s.pausedAt = Date.now(); if (s.rest && s.rest.pausedLeft == null) s.rest.pausedLeft = restLeft(s.rest); if (s.flow?.endsAt && s.flow.left == null) s.flow.left = flowLeft(s.flow) } }) },
  resume() { active.update(s => { if (s.pausedAt) { s.pausedMs += Date.now() - s.pausedAt; s.pausedAt = null; if (s.rest?.pausedLeft != null) { s.rest.endsAt = Date.now() + s.rest.pausedLeft * 1000; s.rest.pausedLeft = null } if (s.flow?.left != null) { s.flow.endsAt = Date.now() + s.flow.left * 1000; s.flow.left = null } } }) },
  /** Im geführten Abschnitt vor oder zurück. Nach dem letzten Schritt folgt nahtlos das Krafttraining. */
  flowStep(d: 1 | -1, skip = false) { active.update(s => {
    const f = s.flow; if (!f) return; const now = Date.now(); if (s.pausedAt) { s.pausedMs += now - s.pausedAt; s.pausedAt = null }
    const l = expand(f.steps); const cur = l[f.i]
    // Überspringen nimmt die ganze Übung mit allen Seiten und Durchgängen
    let i = f.i + d; if (skip && cur) while (i < l.length && l[i].step === cur.step) i++; else if (d < 0) while (i > 0 && l[i]?.rest) i--
    if (d > 0 && cur && l[i]?.step !== cur.step) { if (skip) f.skipped++; else f.done++ } else if (d < 0 && cur && l[Math.max(0, i)]?.step !== cur.step) f.done = Math.max(0, f.done - 1)
    f.i = Math.max(0, i); if (f.i >= l.length && f.role === 'warm') closeFlow(s, now); else arm(f, now)
  }) },
  flowEnd() { active.update(s => closeFlow(s)) },
  flowStart(t: Template, role: 'warm' | 'cool') { active.update(s => { const now = Date.now(); if (s.pausedAt) { s.pausedMs += now - s.pausedAt; s.pausedAt = null } active.closeRest(s, now); s.flow = { ...flowOf(t, role), paused0: s.pausedMs }; arm(s.flow, now) }) },
  /** Satz abschließen und Pause starten. Fehlende Werte werden aus dem übergebenen Vergleichssatz übernommen, der Tipp auf den Haken ist die Bestätigung. */
  complete(exId: string, setId: string, c: { settings: Settings; ex?: Exercise; ref: number | null; ghost?: WSet }): boolean {
    let ok = false
    active.set(exId, setId, (x, e, s) => {
      const now = Date.now()
      if (x.weight == null && c.ghost?.weight != null) x.weight = c.ghost.weight
      if (x.reps == null && c.ghost?.reps != null) x.reps = c.ghost.reps
      if (x.reps == null && x.repMax && x.type === 'W') x.reps = x.repMax
      if (x.time == null && c.ghost?.time != null) x.time = c.ghost.time
      if (x.dist == null && c.ghost?.dist != null) x.dist = c.ghost.dist
      if (!setReady(x, e.kind)) return
      ok = true
      if (s.pausedAt) { s.pausedMs += now - s.pausedAt; s.pausedAt = null }
      active.closeRest(s, now)
      x.done = true; x.doneAt = now; x.suggested = false; x.auto = false
      if (c.ref && x.weight != null && e.kind === 'weight') { x.ref = c.ref; x.pct = r2(pctFrom(c.ref, x.weight)) }
      const nf = nextFocus(s, exId); s.focus = nf.focus
      const left = s.exercises.some(y => y.sets.some(z => !z.done))
      const sec = nf.superset || !c.settings.autoRest || !left ? 0 : restSeconds(x, e, c.ex, c.settings, c.ref)
      s.rest = sec > 0 ? { total: sec, startedAt: now, endsAt: now + sec * 1000, pausedLeft: null, exId, setId } : null
    })
    return ok
  },
  /** Laufende Pause abschließen und die tatsächliche Dauer am Satz vermerken */
  closeRest(s: Session, now = Date.now()) {
    const r = s.rest; if (!r) return
    const x = s.exercises.find(e => e.id === r.exId)?.sets.find(y => y.id === r.setId)
    if (x) x.restActual = Math.round((now - r.startedAt) / 1000)
    s.rest = null
  },
  restAdd(sec: number) { active.update(s => { const r = s.rest; if (!r) return; const left = Math.max(0, restLeft(r) + sec); r.total = Math.max(r.total + sec, left); if (r.pausedLeft != null) r.pausedLeft = left; else r.endsAt = Date.now() + left * 1000; r.fired = false }) },
  restToggle() { active.update(s => { const r = s.rest; if (!r) return; if (r.pausedLeft != null) { r.endsAt = Date.now() + r.pausedLeft * 1000; r.pausedLeft = null } else r.pausedLeft = restLeft(r) }) },
  restRestart() { active.update(s => { const r = s.rest; if (!r) return; r.endsAt = Date.now() + r.total * 1000; r.pausedLeft = null; r.fired = false }) },
  restSkip() { active.update(s => active.closeRest(s)) },
  setRef(exerciseId: string, ref: number, c: Pick<Ctx, 'settings' | 'location'>, ex?: Exercise) { active.update(s => s.exercises.forEach(e => { if (e.exerciseId === exerciseId) e.sets = recalcWarmup(e.sets, ex?.warmup, ref, stepFor(ex ?? { equipment: e.equipment }, c), c.settings.rounding).map((x, i) => (x !== e.sets[i] && x.weight != null && (ex?.warmup?.round ?? true) ? { ...x, weight: fitLoad(ex ?? { equipment: e.equipment }, (ref * x.pct!) / 100, c) } : x)) })) },
  async discard(saved = false) { const s = cur; if (s) watch?.(saved ? 'done' : 'abort', saved ? { ...s, duration: Math.round((Date.now() - s.startedAt - s.pausedMs) / 1000) } : s); clearTimeout(due); due = undefined; cur = null; mirror(null); emit(); await queue; if (s) await db.sessions.delete(s.id); return s },
  /** Einheit dauerhaft als abgeschlossen speichern */
  async finish(patch: Partial<Session> = {}): Promise<Session | null> {
    if (!cur) return null
    const n = structuredClone(cur); const now = Date.now()
    active.closeRest(n, now); closeFlow(n, now)
    if (n.pausedAt) { n.pausedMs += now - n.pausedAt; n.pausedAt = null }
    Object.assign(n, { status: 'done', endedAt: now, rest: null, focus: null }, patch)
    n.duration = Math.round((n.endedAt! - n.startedAt - n.pausedMs) / 1000)
    n.exercises.forEach(e => e.sets.forEach(x => { x.suggested = false }))
    await persist(n); mirror(null); cur = null; emit(); watch?.('done', n)
    return n
  },
}
export const useActive = () => useSyncExternalStore(active.subscribe, active.get)

export const progressionFor = (ex: Exercise | undefined, sessions: Session[], c: Pick<Ctx, 'settings' | 'location'>, plan?: WSet[], now?: number): Tip | null => !may('training') ? null : smartTip(ex, sessions, c, plan, now)

/** Übung in der laufenden Einheit ersetzen. Erledigte Sätze der alten Übung bleiben als eigener Eintrag stehen. */
export function replaceExercise(s: Session, sxId: string, n: SessionExercise) {
  const k = s.exercises.findIndex(x => x.id === sxId); if (k < 0) return; const old = s.exercises[k]; const done = old.sets.filter(x => x.done); const left = old.sets.filter(x => !x.done && isWork(x))
  n.superset = old.superset
  // Anzahl und Wiederholungsbereich der offenen Sätze übernehmen, Gewichte kommen aus der eigenen Historie
  if (left.length) n.sets = [...n.sets.filter(x => x.type === 'W'), ...left.map(x => ({ id: uid(), type: x.type, done: false, weight: null, reps: null, repMin: x.repMin, repMax: x.repMax, rest: x.rest }))]
  if (done.length) { old.sets = done; s.exercises.splice(k + 1, 0, n) } else s.exercises[k] = n
  s.exercises = tidySupersets(s.exercises); s.focus = n.id
}
