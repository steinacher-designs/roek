import { beforeEach, describe, expect, it } from 'vitest'
import { db, remove, seed, wipe, patchSettings } from '../src/lib/db'
import { active, makeSession, makeExercise, progressionFor, fillFromGhost, nextFocus, tidySupersets, type Ctx } from '../src/lib/active'
import { ghosts, ghostSet, records, exercisePoints, maxesOf, summarize, streak, expectedDuration, comparable, muscleStats, bestTime } from '../src/lib/stats'
import { copyWeek, deleteEntry, entryFrom, findDuplicate, linkPlan, materialize, moveEntry, repeatWeek, stopRecurring } from '../src/lib/plan'
import { milestones, newBench, syncAwards, type Facts } from '../src/lib/awards'
import { importSetsCsv, makeBackup, readBackup, restoreBackup, setsCsv, toCsv } from '../src/lib/backup'
import type { Activity, Session, WSet } from '../src/lib/types'
import { addDays, dayKey, uid, weekStart } from '../src/lib/format'

const ctx = async (): Promise<Ctx> => ({ settings: (await db.settings.get('main'))!, location: await db.locations.get('loc-gym'), sessions: await db.sessions.toArray(), exercises: new Map((await db.exercises.toArray()).map(e => [e.id, e])) })
const mk = async (day: string, sets: Partial<WSet>[], ex = 'bankdruecken', o: Partial<Session> = {}) => {
  const c = await ctx(); const s = makeSession(c, { at: new Date(day + 'T18:00').getTime() }); const e = makeExercise(c.exercises.get(ex)!, c)
  e.sets = sets.map(x => ({ id: uid(), type: 'A', done: true, weight: null, reps: null, ...x })) as WSet[]
  const r: Session = { ...s, exercises: [e], status: 'done', duration: 3600, endedAt: s.startedAt + 36e5, ...o }; await db.sessions.put(r); return r
}
const act = (day: string, o: Partial<Activity> = {}): Activity => ({ id: uid(), sport: 'run', name: 'Lauf', startedAt: new Date(day + 'T07:00').getTime(), day, distance: 10000, duration: 3000, source: 'manual', ...o })
const facts = async (): Promise<Facts> => ({ sessions: await db.sessions.toArray(), activities: await db.activities.toArray(), plan: await db.plan.toArray(), benchmarks: await db.benchmarks.toArray(), weekGoal: () => 2, exercises: new Map() })
beforeEach(async () => { if (active.get()) await active.discard(); await wipe() })

describe('Kernablauf', () => {
  it('TEST 01: Training anlegen, tracken, speichern, Vorwerte sehen', async () => {
    let c = await ctx(); await active.start(makeSession(c, { name: 'Push' }))
    active.update(s => { s.exercises.push(makeExercise(c.exercises.get('bankdruecken')!, c)) })
    const e = active.get()!.exercises[0]; expect(e.sets).toHaveLength(3); expect(e.sets.every(s => s.type === 'A' && !s.done)).toBe(true)
    active.set(e.id, e.sets[0].id, x => { x.weight = 40; x.reps = 8 })
    expect(active.complete(e.id, e.sets[0].id, { settings: c.settings, ref: null })).toBe(true)
    expect(active.get()!.rest!.total).toBe(120); active.restSkip(); expect(active.get()!.rest).toBeNull()
    active.ex(e.id, x => { x.sets.push({ id: uid(), type: 'A', done: false }) }); expect(active.get()!.exercises[0].sets).toHaveLength(4)
    const done = await active.finish(); expect(done!.status).toBe('done'); expect((await db.sessions.toArray())).toHaveLength(1)
    c = await ctx(); const g = ghosts(c.sessions, 'bankdruecken')[0]; expect(ghostSet(g, 'A', 0)).toMatchObject({ weight: 40, reps: 8 }); expect(ghostSet(g, 'W', 0)).toBeUndefined()
  })
  it('leere Sätze lassen sich nicht abschließen, Vorwerte nur per Bestätigung', async () => {
    const c = await ctx(); await active.start(makeSession(c, {})); active.update(s => { s.exercises.push(makeExercise(c.exercises.get('bankdruecken')!, c)) })
    const e = active.get()!.exercises[0]; expect(active.complete(e.id, e.sets[0].id, { settings: c.settings, ref: null })).toBe(false)
    expect(active.complete(e.id, e.sets[0].id, { settings: c.settings, ref: 100, ghost: { id: 'g', type: 'A', done: true, weight: 80, reps: 8 } })).toBe(true)
    expect(active.get()!.exercises[0].sets[0]).toMatchObject({ weight: 80, reps: 8, pct: 80, ref: 100, done: true })
  })
  it('TEST 02: Aufwärmsätze, Typwechsel erhält Werte', async () => {
    await db.exercises.update('bankdruecken', { refManual: 100, warmup: { enabled: true, round: true, auto: true, steps: [{ pct: 30, reps: 12, rest: 60 }, { pct: 60, reps: 8, rest: 60 }] } })
    const c = await ctx(); await active.start(makeSession(c, { template: (await db.templates.get('tpl-push'))! }))
    const e = active.get()!.exercises[0]; expect(e.sets.map(s => [s.type, s.weight])).toEqual([['W', 30], ['W', 60], ['A', null], ['A', null], ['A', null]])
    active.set(e.id, e.sets[1].id, x => { x.type = 'A' }); expect(active.get()!.exercises[0].sets[1]).toMatchObject({ type: 'A', weight: 60, reps: 8 })
  })
  it('TEST 04: Neuladen stellt Eingaben und Timer wieder her', async () => {
    const c = await ctx(); await active.start(makeSession(c, { template: (await db.templates.get('tpl-push'))! }))
    const e = active.get()!.exercises[0]; active.set(e.id, e.sets[0].id, x => { x.weight = 72.5; x.reps = 8 }); active.complete(e.id, e.sets[0].id, { settings: c.settings, ref: null })
    const before = structuredClone(active.get()); await active.flush(); await active.load(); expect({ ...active.get(), updatedAt: 0 }).toEqual({ ...before, updatedAt: 0 }); expect(active.get()!.rest!.endsAt).toBeGreaterThan(Date.now())
  })
  it('TEST 04: Absturz direkt nach der letzten Ziffer', async () => {
    const c = await ctx(); await active.start(makeSession(c, { template: (await db.templates.get('tpl-push'))! })); const e = active.get()!.exercises[0]; const stale = structuredClone(await db.sessions.get(active.get()!.id))!
    active.set(e.id, e.sets[0].id, x => { x.weight = 42.5 }); await active.flush(); await db.sessions.put(stale); await db.sessions.where('id').equals(stale.id).modify({ updatedAt: Date.now() - 500 }); await active.load(); expect(active.get()!.exercises[0].sets[0].weight).toBe(42.5)
    await active.finish(); await active.load(); expect(active.get()).toBeNull()
  })
  it('TEST 05: Vorlagenänderung lässt Historie unberührt', async () => {
    const c = await ctx(); await active.start(makeSession(c, { template: (await db.templates.get('tpl-push'))! })); const d = (await active.finish())!
    await db.templates.update('tpl-push', { name: 'Neu', items: [] }); await db.exercises.update('bankdruecken', { de: 'Anders', refManual: 200 }); expect(await db.sessions.get(d.id)).toEqual(expect.objectContaining({ name: 'Push', exercises: d.exercises }))
    await remove('templates', 'tpl-push'); expect((await db.sessions.get(d.id))!.exercises).toHaveLength(7)
  })
  it('Pausieren hält Training und Satzpause an', async () => {
    const c = await ctx(); await active.start(makeSession(c, {})); active.update(s => { s.rest = { total: 60, startedAt: Date.now(), endsAt: Date.now() + 6e4, exId: 'x', setId: 'y' } })
    active.pause(); expect(active.get()!.rest!.pausedLeft).toBeGreaterThan(59); active.resume(); expect(active.get()!.pausedAt).toBeNull(); expect(active.get()!.rest!.pausedLeft).toBeNull()
    active.restAdd(-15); expect(active.get()!.rest!.endsAt - Date.now()).toBeLessThan(45100); active.restAdd(-90); expect(active.get()!.rest!.endsAt).toBeLessThanOrEqual(Date.now() + 5)
  })
  it('Supersatz wechselt ohne Pause zur nächsten Übung', async () => {
    const c = await ctx(); const s = makeSession(c, {}); const a = makeExercise(c.exercises.get('bizeps-kh')!, c); const b = makeExercise(c.exercises.get('trizeps-seil')!, c); a.superset = b.superset = 'g'; s.exercises = [a, b]
    a.sets[0].done = true; expect(nextFocus(s, a.id)).toEqual({ focus: b.id, superset: true }); b.sets[0].done = true; expect(nextFocus(s, b.id)).toEqual({ focus: a.id, superset: false })
  })
  it('Umsortieren löst getrennte Supersätze auf', () => { const g = (l: (string | null)[]) => tidySupersets(l.map(superset => ({ superset }))).map(x => x.superset); expect(g(['a', 'a', null])).toEqual(['a', 'a', null]); expect(g(['a', null, 'a'])).toEqual([null, null, null]); expect(g(['a', 'a', null, 'a', 'a'])).toEqual(['a', 'a', null, null, null]) })
  it('Vergleichswerte übernehmen markiert nichts als erledigt', async () => {
    await mk('2026-12-01', [{ type: 'W', weight: 30, reps: 12 }, { weight: 70, reps: 8 }, { weight: 70, reps: 7 }]); const c = await ctx(); const e = makeExercise(c.exercises.get('bankdruecken')!, c); const f = fillFromGhost(e, ghosts(c.sessions, 'bankdruecken')[0])
    expect(f.sets.map(s => [s.weight, s.reps, s.done])).toEqual([[70, 8, false], [70, 7, false], [null, null, false]])
  })
  it('Progression nur als Vorschlag', async () => {
    await db.exercises.update('bankdruecken', { prog: { enabled: true, repMin: 6, repMax: 8, sets: 3, step: 2.5 } }); await mk('2026-12-01', [{ weight: 70, reps: 8 }, { weight: 70, reps: 8 }, { weight: 70, reps: 8 }]); const c = await ctx()
    expect(progressionFor(c.exercises.get('bankdruecken'), c.sessions, c, undefined, Date.parse('2026-12-08'))?.weight).toBe(72.5); expect(progressionFor(c.exercises.get('bankdruecken'), c.sessions, { ...c, settings: { ...c.settings, overload: false } }, undefined, Date.parse('2026-12-08'))).toBeNull()
  })
})
describe('Statistik', () => {
  it('Aufwärmsätze verfälschen weder Rekorde noch Maximum', async () => {
    await mk('2026-12-01', [{ type: 'W', weight: 200, reps: 1 }, { weight: 80, reps: 8 }]); await mk('2026-12-05', [{ weight: 85, reps: 1 }]); const s = await db.sessions.toArray()
    expect(maxesOf(exercisePoints(s, 'bankdruecken'))).toMatchObject({ max: 85, rm1: 85, e1rm: 101.33 }); expect(records(s)).toEqual([expect.objectContaining({ value: 85, prev: 80 })])
  })
  it('Bearbeiten der Historie rechnet Rekorde neu', async () => { await mk('2026-12-01', [{ weight: 80, reps: 8 }]); const b = await mk('2026-12-05', [{ weight: 90, reps: 5 }]); expect(records(await db.sessions.toArray())).toHaveLength(1); b.exercises[0].sets[0].weight = 75; await db.sessions.put(b); expect(records(await db.sessions.toArray())).toHaveLength(0) })
  it('Wochensumme, Serie und Trainingspause', async () => {
    const mon = weekStart('2026-12-24'); for (const o of [0, -7, -21]) { await mk(addDays(mon, o), [{ weight: 1, reps: 1 }]); await db.activities.put(act(addDays(mon, o + 1))) }
    const s = await db.sessions.toArray(); const a = await db.activities.toArray(); expect(summarize(s, a, mon, addDays(mon, 6))).toMatchObject({ strength: 1, endurance: 1, total: 2, km: 10, time: 6600 })
    expect(streak(s, a, [], () => 2, '2026-12-24')).toBe(2); expect(streak(s, a, [{ id: 'b', from: addDays(mon, -14), to: addDays(mon, -8), reason: 'Urlaub' }], () => 2, '2026-12-24')).toBe(3)
  })
  it('Dauer aus vergangenen Einheiten', async () => { const t = (await db.templates.get('tpl-push'))!; const st = (await db.settings.get('main'))!; expect(expectedDuration(t, [], [], st).measured).toBe(false); for (const [i, d] of [3000, 4000, 9000].entries()) await mk(`2026-12-0${i + 1}`, [{ weight: 1, reps: 1 }], 'bankdruecken', { templateId: t.id, duration: d }); expect(expectedDuration(t, await db.sessions.toArray(), [], st)).toEqual({ sec: 4000, measured: true }) })
  it('Vergleichbares Training und Muskelgruppen', async () => { const a = await mk('2026-12-01', [{ weight: 80, reps: 8 }]); const b = await mk('2026-12-05', [{ type: 'W', weight: 40, reps: 8 }, { weight: 85, reps: 8 }]); const s = await db.sessions.toArray(); expect(comparable(b, s)?.id).toBe(a.id); expect(muscleStats(s, 0, Infinity)[0]).toMatchObject({ muscle: 'Brust', sets: 2, volume: 1320 }) })
  it('Bestzeit nur aus passender Distanz', () => { expect(bestTime([act('2026-12-01', { distance: 5050, duration: 1500 })], 5000)!.sec).toBeCloseTo(1485.1, 0); expect(bestTime([act('2026-12-01', { distance: 8000, duration: 2400 })], 5000)).toBeNull(); expect(bestTime([act('2026-12-01', { distance: 8000, best: { '5000': 1400 } })], 5000)!.sec).toBe(1400) })
})
describe('Plan', () => {
  it('TEST 06: sechs Einheiten verteilen, verschieben, absolvieren', async () => {
    const mon = '2026-12-21'; const t = await db.templates.orderBy('order').limit(6).toArray(); await db.plan.bulkAdd(t.map((x, i) => entryFrom(x, addDays(mon, i)))); const e = (await db.plan.where('date').equals(mon).first())!
    await moveEntry(e.id, addDays(mon, 6)); expect(await db.plan.get(e.id)).toMatchObject({ date: addDays(mon, 6), movedFrom: mon }); await moveEntry(e.id, mon); expect((await db.plan.get(e.id))!.movedFrom).toBeNull()
    expect(await linkPlan({ day: mon, templateId: e.templateId, sport: 'strength', sessionId: 's1' })).toBe(e.id); expect((await db.plan.toArray()).filter(p => p.sessionId || p.activityId)).toHaveLength(1)
  })
  it('Wiederkehrend ohne Doppelungen, Übersprungenes bleibt weg', async () => {
    await db.plan.bulkAdd((await db.templates.limit(2).toArray()).map((x, i) => entryFrom(x, addDays('2026-12-21', i)))); expect(await repeatWeek('2026-12-21')).toBe(2); await materialize('2026-12-21', '2027-01-10'); await materialize('2026-12-21', '2027-01-10'); expect(await db.plan.count()).toBe(6)
    const e = (await db.plan.where('date').equals('2026-12-28').first())!; await deleteEntry(e); await materialize('2026-12-28', '2027-01-03'); expect((await db.plan.get(e.id))!.skipped).toBe(true); expect(await copyWeek('2026-12-21', '2027-02-01')).toBe(2)
    await stopRecurring((await db.recurring.toArray())[0].id); expect(await db.recurring.count()).toBe(1)
  })
  it('Doppelte Aktivitäten', () => { const a = act('2026-12-01'); expect(findDuplicate({ ...a, startedAt: a.startedAt + 6e4, distance: 10080, source: 'garmin' }, [a])).toBe(a); expect(findDuplicate({ ...a, startedAt: a.startedAt + 36e5 }, [a])).toBeUndefined() })
})
describe('Auszeichnungen', () => {
  it('TEST 07: Meilensteine, keine Doppelungen, Rücknahme nach Bearbeitung', async () => {
    const b = newBench({}); expect(milestones(b)).toEqual([50, 60, 70, 80, 90, 100]); await db.benchmarks.add(b); await mk('2026-12-01', [{ type: 'W', weight: 100, reps: 1 }, { weight: 60, reps: 8 }]); const n = await syncAwards(await facts()); expect(n.map(x => x.value).sort()).toEqual(['50 kg', '60 kg']); expect(await syncAwards(await facts())).toEqual([]); expect(await db.awards.count()).toBe(2)
    const s = (await db.sessions.toArray())[0]; s.exercises[0].sets[1].weight = 50; await db.sessions.put(s); await syncAwards(await facts()); expect(await db.awards.count()).toBe(1); expect(milestones(b, 104)).toEqual([50, 60, 70, 80, 90, 100, 110])
  })
  it('Mindestwiederholungen', async () => { await db.benchmarks.add(newBench({ minReps: 5 })); await mk('2026-12-01', [{ weight: 60, reps: 3 }, { weight: 50, reps: 5 }]); expect((await syncAwards(await facts())).map(x => x.value)).toEqual(['50 kg']) })
  it('Grundstein nach zehn Einheiten, Zeitziel', async () => { for (let i = 1; i <= 10; i++) await db.activities.add(act(`2026-11-${String(i).padStart(2, '0')}`, { distance: 5000, duration: 1600 - i * 20 })); await db.benchmarks.add(newBench({ type: 'time', name: '5 km', sport: 'run', distance: 5000, target: 1500, recurring: false })); const k = (await syncAwards(await facts())).map(x => x.key); expect(k).toContain('core:foundation'); expect(k.some(x => x.startsWith('bm:'))).toBe(true) })
})
describe('Sicherung', () => {
  it('Backup hin und zurück, verlustfrei', async () => { await mk('2026-12-01', [{ weight: 80, reps: 8 }]); await patchSettings({ name: 'Test' }); const b = readBackup(JSON.stringify(await makeBackup())); await wipe(); expect(await db.sessions.count()).toBe(0); await restoreBackup(b, 'replace'); expect((await makeBackup()).tables).toEqual(b.tables) })
  it('Zusammenführen erzeugt keine Doppelungen, lehnt Fremdes ab', async () => { await mk('2026-12-01', [{ weight: 80, reps: 8 }]); const b = await makeBackup(); await restoreBackup(b, 'merge'); expect(await db.sessions.count()).toBe(1); expect(() => readBackup('{"a":1}')).toThrow(); expect(() => readBackup('x')).toThrow(); expect(() => readBackup(JSON.stringify({ ...b, schema: 99 }))).toThrow(/neuer/) })
  it('Fehlgeschlagene Wiederherstellung lässt Daten unberührt', async () => { await mk('2026-12-01', [{ weight: 80, reps: 8 }]); const b = await makeBackup(); (b.tables.awards as unknown[]) = [{ id: 'a', key: 'x' }, { id: 'b', key: 'x' }]; b.tables.sessions = []; await expect(restoreBackup(b, 'replace')).rejects.toThrow(); expect(await db.sessions.count()).toBe(1) })
  it('CSV-Export, Import und Doppelschutz', async () => { await mk('2026-12-01', [{ type: 'W', weight: 40, reps: 10 }, { weight: 72.5, reps: 8 }]); const csv = setsCsv(await db.sessions.toArray()); expect(csv).toContain('72,5'); expect((await importSetsCsv(csv))).toMatchObject({ added: 0, skipped: 1 }); await db.sessions.clear(); expect(await importSetsCsv(csv)).toMatchObject({ added: 1 }); expect((await db.sessions.toArray())[0].exercises[0].sets[1]).toMatchObject({ weight: 72.5, reps: 8, type: 'A' }); expect(toCsv(['a'], [['=1+1']])).toContain("'=1+1") })
  it('Bibliothek: mindestens 150 Übungen, eigene Angaben überstehen Updates', async () => { expect(await db.exercises.count()).toBeGreaterThanOrEqual(150); await db.exercises.update('beinpresse', { notes: 'Sitz 4' }); await seed(); expect((await db.exercises.get('beinpresse'))!.notes).toBe('Sitz 4'); expect(dayKey()).toMatch(/^\d{4}/) })
})
