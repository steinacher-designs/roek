import { painToday } from '../lib/adaptday'
import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Check, ChevronDown, Copy, Disc3, Ellipsis, Flag, History, Link2, NotebookPen, Pause, Percent, Play, Plus, Repeat2, Timer, Trash2, Unlink2 } from 'lucide-react'
import type { Activity, Exercise, Session, SessionExercise, SetType, WSet } from '../lib/types'
import { useData, checkAwards } from '../lib/data'
import { active, fillFromGhost, makeExercise, progressionFor, refFor, replaceExercise, restSeconds, setReady, stepFor, tidySupersets, useActive, usesBar, warmBase } from '../lib/active'
import { elapsed, isWork, pctFrom, r2, REF_LABEL, SET_TYPES, setLabels, typeIndex } from '../lib/calc'
import { ghosts, ghostSet, MOBILITY, records, type Ghost } from '../lib/stats'
import { ago, clock, dateFull, dayKey, fromDisp, hms, kg, num, plural, signed, toDisp, uid, unitFor, w, type Unit } from '../lib/format'
import { switchUnit } from '../lib/units'
import { db } from '../lib/db'
import { linkPlan } from '../lib/plan'
import { alternatives, fitLoad } from '../lib/smart'
import { routineSec } from '../lib/routine'
import { about, RoutineRun } from '../ui/routine'
import { buzz } from '../lib/effects'
import { later, socialOn, summaryOf, tick } from '../lib/social'
import { LivePanel } from '../ui/live'
import { ask, closePad, confirmDelete, go, pad, toast, useNow, usePadId } from '../ui/store'
import { Btn, Card, Header, IconBtn, Num, Page, Row, Seg, Sheet, Swipe, Text } from '../ui/kit'
import { RestDock } from '../ui/rest'
import { LiveBurn } from '../ui/burn'
import { energyCfg, personOf, strengthBurn } from '../lib/energy'
import { flag } from '../lib/remote'
import { calm } from '../ui/motion'
import { fmtSet, PercentSheet, PlateSheet, RefSheet, SetLine, warmupsFor } from '../ui/tools'
import { Picker } from '../ui/picker'
import { reveal } from '../ui/plaque'
import { LiveEndurance } from './LiveEndurance'

type Open = { t: 'type' | 'plates'; sx: string; set: string } | { t: 'menu' | 'tip' | 'pct' | 'ref' | 'swap' | 'ghost' | 'warm' | 'rest'; sx: string } | { t: 'add' | 'more' | 'note' } | null

async function finishSession(): Promise<Session | null> {
  const s = await active.finish(); if (!s) return null
  // Verbrauch mit dem heutigen Gewicht festhalten, damit er später gleich bleibt
  const set = await db.settings.get('main'); if (set && energyCfg(set).on && flag('energy')) { const w = (await db.body.where('key').equals('weight').sortBy('date')).pop(); const rhr = await db.body.where('key').equals('rhr').toArray(); s.energy = strengthBurn(s, personOf(set, rhr, w?.value)); await db.sessions.update(s.id, { energy: s.energy }) }
  await linkPlan({ planId: s.planId, day: dayKey(s.startedAt), templateId: s.templateId, sport: s.sport, sessionId: s.id })
  reveal.show(await checkAwards())
  const st = await db.settings.get('main')
  if (st && s.live) await later(st, 'live_finish', { p_id: s.live.id, p_session: s.id, p_summary: summaryOf(s, await db.sessions.where('status').equals('done').toArray(), st.bwVolume) })
  if (st && socialOn(st)) void tick(st, true)
  // Freiwillig: fertiges Krafttraining im Hintergrund an Strava senden
  if (st?.stravaSend && s.sport === 'strength' && navigator.onLine && (await db.meta.get('on:strava'))?.value) void import('../lib/cloud').then(c => c.sendToStrava(st, s).catch(() => {}))
  return s
}
function Clock({ s }: { s: Session }) { const now = useNow(); return <span className="mono text-[17px] font-medium" role="timer" aria-label="Trainingszeit">{hms(elapsed(s, now))}</span> }

export default function SessionScreen() {
  const s = useActive(); const ready = active.ready()
  useEffect(() => { if (ready && !s) go('/training', true) }, [ready, s])
  if (!s) return null
  if (s.flow) return <Guided s={s} />
  return s.sport === 'strength' ? <Strength s={s} /> : <LiveEndurance s={s} />
}
/** Eigenständige Mobility- oder Stretching-Einheit speichern */
async function finishMobility() {
  const x = active.get(); if (!x) return; if (x.flow) active.flowEnd(); const s = active.get()!; const sec = Math.round(elapsed(s))
  if (!s.warm?.done) { await active.discard(); go('/training', true); return toast('Nichts gespeichert, weil keine Übung erledigt wurde') }
  const a: Activity = { id: uid(), sport: 'other', kind: MOBILITY, name: s.name, startedAt: s.startedAt, day: dayKey(s.startedAt), duration: sec, distance: null, source: 'live', templateId: s.templateId }
  await db.activities.add(a); await active.discard(true); await db.activities.update(a.id, { planId: await linkPlan({ planId: s.planId, day: a.day, templateId: s.templateId, sport: 'other', activityId: a.id, duration: sec }) }); reveal.show(await checkAwards()); go('/', true); toast(`${a.name} gespeichert`)
}
function Guided({ s }: { s: Session }) {
  const role = s.flow!.role
  const end = async () => { if (role === 'mob') return finishMobility(); if (role === 'cool') { const r = await finishSession(); if (r) go(`/log/${r.id}/fertig`, true) } }
  const discard = async () => { if (await confirmDelete('Training verwerfen?', 'Diese Einheit wird nicht gespeichert.', 'Verwerfen')) { await active.discard(); go('/training', true) } }
  return <Page><Header left={<button className="pill press" aria-label="Training minimieren" onClick={() => go('/')}><ChevronDown size={21} strokeWidth={1.7} /></button>} title={<span className="text-[21px] tracking-[-.03em]">{s.name}.</span>} right={<div className="flex gap-2"><span className="pill !px-4"><Clock s={s} /></span>{role !== 'cool' && <button className="pill press" aria-label="Training verwerfen" onClick={discard}><Trash2 size={17} strokeWidth={1.6} /></button>}</div>} /><RoutineRun s={s} onEnd={() => void end()} /></Page>
}
function Strength({ s }: { s: Session }) {
  const d = useData(); const [o, setO] = useState<Open>(null); const close = () => setO(null); const typing = !!usePadId()
  const refs = useRef(new Map<string, HTMLDivElement>()); const first = useRef(true)
  // Nur bei Wechsel der Übung scrollen, beim Öffnen direkt zur zuletzt bearbeiteten
  useEffect(() => { const el = s.focus ? refs.current.get(s.focus) : null; const start = first.current; first.current = false; if (!el) return
    // Steht die Übung schon gut im Blick, bleibt die Ansicht ruhig
    const t = setTimeout(() => { const b = el.getBoundingClientRect(); const top = 92 + (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-t')) || 0); if (!start && b.top >= top - 24 && (b.bottom <= innerHeight - 96 || b.top <= innerHeight * 0.3)) return; window.scrollTo({ top: b.top + scrollY - top, behavior: start || calm() ? 'instant' : 'smooth' }) }, start ? 0 : 270)
    // Greift der Finger vorher selbst zu, bleibt die Ansicht, wo sie ist
    const stop = () => clearTimeout(t); addEventListener('pointerdown', stop, { once: true }); return () => { stop(); removeEventListener('pointerdown', stop) } }, [s.focus])
  const sx = o && 'sx' in o ? s.exercises.find(e => e.id === o.sx) : undefined; const lib = sx && d.exercises.get(sx.exerciseId)
  const open = s.exercises.reduce((n, e) => n + e.sets.filter(x => !x.done).length, 0); const doneSets = s.exercises.reduce((n, e) => n + e.sets.filter(x => x.done).length, 0)
  const finEx = s.exercises.filter(e => e.sets.length && e.sets.every(x => x.done)).length
  const discard = async () => { if (await confirmDelete('Training verwerfen?', 'Alle Eingaben dieser Einheit werden gelöscht.', 'Verwerfen')) { const old = await active.discard(); if (old?.live) void later(d.settings, 'live_finish', { p_id: old.live.id, p_session: null, p_summary: null }); go('/training', true); toast('Training verworfen', async () => { if (old) { await active.start({ ...old, status: 'active', live: null }); go('/session') } }) } }
  const end = async () => {
    closePad()
    if (!doneSets) { const r = await ask({ title: 'Noch kein Satz erledigt', text: 'Ohne erledigten Satz wird nichts gespeichert.', actions: [{ label: 'Weiter trainieren', value: 'go', kind: 'main' }, { label: 'Training verwerfen', value: 'x', kind: 'rust' }] }); if (r === 'x') { await active.discard(); go('/training', true) } return }
    if (open) {
      const r = await ask({ title: open === 1 ? 'Ein Satz ist noch offen' : `${open} Sätze sind noch offen`, actions: [{ label: 'Weiter trainieren', value: 'go', kind: 'main' }, { label: 'Offene Sätze entfernen und beenden', value: 'rm', kind: 'soft' }, { label: 'Trotzdem abschließen', value: 'keep', kind: 'soft' }] })
      if (r === 'rm') active.update(x => { x.exercises.forEach(e => { e.sets = e.sets.filter(y => y.done) }); x.exercises = x.exercises.filter(e => e.sets.length) }); else if (r !== 'keep') return
    }
    const cool = d.routine(s.coolId)
    if (cool?.steps?.length && !s.cool) { const r = await ask({ title: `Noch ${cool.name}?`, text: `${plural(cool.steps.length, 'Übung', 'Übungen')}, ${about(routineSec(cool))}. Zählt zur selben Einheit.`, actions: [{ label: 'Cool-down starten', value: 'c', kind: 'main' }, { label: 'Ohne Cool-down beenden', value: 'y', kind: 'soft' }, { label: 'Weiter trainieren', value: 'n', kind: 'soft' }] }); if (r === 'c') return active.flowStart(cool, 'cool'); if (r !== 'y') return }
    const r = await finishSession(); if (r) go(`/log/${r.id}/fertig`, true)
  }
  const add = (ex: Exercise) => { const n = makeExercise(ex, d); active.update(x => { x.exercises.push(n); x.focus = n.id }); close() }
  return <Page docked>
    <Header left={<button className="pill press" aria-label="Training minimieren" onClick={() => go('/')}><ChevronDown size={21} strokeWidth={1.7} /></button>} title={<span className="text-[21px] tracking-[-.03em]">{s.name}.</span>} right={<button className="pill press !px-4 gap-2" onClick={() => (s.pausedAt ? active.resume() : active.pause())} aria-label={s.pausedAt ? 'Training fortsetzen' : 'Training pausieren'}>{s.pausedAt ? <Play size={14} fill="currentColor" strokeWidth={0} /> : <Pause size={14} fill="currentColor" strokeWidth={0} className="opacity-60" />}<Clock s={s} /></button>} />
    <div className="flex items-center justify-between mb-2.5 mt-1 px-1"><span className="sub">{s.pausedAt ? 'Training pausiert' : `${finEx} von ${plural(s.exercises.length, 'Übung', 'Übungen')}, ${plural(doneSets, 'Satz', 'Sätze')} erledigt`}<LiveBurn s={s} prefix=", rund " /></span><IconBtn label="Mehr zum Training" className="-mr-2 -my-2" onClick={() => setO({ t: 'more' })}><Ellipsis size={20} strokeWidth={1.6} /></IconBtn></div>
    {s.live && <LivePanel s={s} />}
    {!s.exercises.length && <Card className="px-6 py-8"><p className="h3">Womit beginnst du?</p><p className="sub mt-1">Füge die erste Übung hinzu. Als Vorlage speichern geht am Ende.</p></Card>}
    <div className="grid gap-2.5">{s.exercises.map((e, i) => <div key={e.id} className={e.superset && s.exercises[i - 1]?.superset === e.superset ? '-mt-[7px]' : ''} ref={n => { if (n) refs.current.set(e.id, n); else refs.current.delete(e.id) }}>
      {e.superset && s.exercises[i - 1]?.superset !== e.superset && <div className="flex items-center gap-2 sub ml-3 mb-1.5"><Link2 size={14} />Supersatz</div>}
      <ExerciseCard startedAt={s.startedAt} e={e} open={s.focus === e.id} set={setO} />
    </div>)}</div>
    <div className="grid grid-cols-2 gap-2.5 mt-4"><button className="btn glass press !rounded-full" onClick={() => setO({ t: 'add' })}><Plus size={18} strokeWidth={1.7} />Übung</button><Btn onClick={end}><Flag size={17} strokeWidth={1.8} />Beenden</Btn></div>
    {s.rest && <RestDock />}
    {o?.t === 'tip' && sx && <TipSheet e={sx} onClose={close} />}
    {o?.t === 'add' && <Sheet tall title="Übung hinzufügen" onClose={close}><Picker onPick={add} /></Sheet>}
    {o?.t === 'swap' && sx && <SwapSheet s={s} e={sx} onClose={close} />}
    {o?.t === 'pct' && sx && <PercentSheet exerciseId={sx.exerciseId} sxId={sx.id} onClose={close} />}
    {o?.t === 'ref' && lib && <RefSheet ex={lib} onClose={close} />}
    {o?.t === 'plates' && sx && <PlateSheet exercise={lib} sxId={sx.id} setId={o.set} weight={sx.sets.find(x => x.id === o.set)?.weight ?? ghostSet(ghosts(d.sessions, sx.exerciseId)[0], 'A', 0)?.weight ?? refFor(lib, d.sessions).value} onClose={close} />}
    {o?.t === 'type' && sx && <SetSheet s={s} e={sx} id={o.set} onClose={close} openPlates={() => setO({ t: 'plates', sx: sx.id, set: o.set })} />}
    {o?.t === 'menu' && sx && <ExMenu s={s} e={sx} ex={lib} go={setO} onClose={close} />}
    {o?.t === 'rest' && sx && <Sheet title="Satzpause" sub={sx.name} onClose={close}><div className="flex items-center justify-between py-2"><span>Pause zwischen Arbeitssätzen</span><Num label="Satzpause" mode="clock" step={15} value={sx.rest ?? lib?.rest ?? d.settings.rest.A} set={v => active.ex(sx.id, e => { e.rest = v })} /></div><p className="sub mt-2 mb-4">Gilt für dieses Training. Dauerhaft in den Einstellungen der Übung.</p><Btn className="w-full" onClick={close}>Fertig</Btn></Sheet>}
    {o?.t === 'ghost' && sx && <GhostSheet s={s} e={sx} onClose={close} />}
    {(o?.t === 'more' || o?.t === 'note') && <Sheet title={`${s.name}.`} sub={`Gestartet um ${new Date(s.startedAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}`} onClose={close}>
      <Text area label="Notiz zum Training" placeholder="Notiz zum Training" value={s.notes ?? ''} set={v => active.update(x => { x.notes = v })} />
      <div className="rows -mx-[18px] mt-3"><Row icon={s.pausedAt ? <Play size={18} strokeWidth={1.6} /> : <Pause size={18} strokeWidth={1.6} />} label={s.pausedAt ? 'Training fortsetzen' : 'Training pausieren'} chevron={false} onClick={() => { if (s.pausedAt) active.resume(); else active.pause(); close() }} />
        <Row icon={<Timer size={18} strokeWidth={1.6} />} label="Später fortsetzen" sub="Hält die Zeit an" chevron={false} onClick={() => { active.pause(); go('/') }} />
        <Row icon={<History size={18} strokeWidth={1.6} />} label="Alle Werte vom letzten Mal vorschlagen" sub="Füllt nur offene Sätze" chevron={false} onClick={() => { active.update(x => { x.exercises = x.exercises.map(e => fillFromGhost(e, pickGhost(d.sessions, e, x))) }); toast('Werte als Vorschlag eingetragen'); close() }} />
        <Row danger icon={<Trash2 size={18} strokeWidth={1.6} />} label="Training verwerfen" onClick={() => { close(); void discard() }} /></div></Sheet>}
    <div className={`padspace ${typing ? 'on' : ''}`} />
  </Page>
}
/** Bei gemeldeten Schmerzen oder an einem entlasteten Tag kein Vorschlag nach oben */
const calmTip = (t: ReturnType<typeof progressionFor>, d: ReturnType<typeof useData>) => (t && t.delta > 0 && (active.get()?.adapt?.ease || painToday(d)) ? null : t)
const pickGhost = (all: Session[], e: SessionExercise, s: Pick<Session, 'startedAt'>): Ghost | undefined => { const g = ghosts(all, e.exerciseId, s.startedAt); return (e.ghostId && g.find(x => x.session.id === e.ghostId)) || g[0] }

const ExerciseCard = memo(function ExerciseCard({ startedAt, e, open, set }: { startedAt: number; e: SessionExercise; open: boolean; set: (o: Open) => void }) {
  const d = useData(); const ex = d.exercises.get(e.exerciseId); const g = useMemo(() => pickGhost(d.sessions, e, { startedAt }), [d.sessions, e.exerciseId, e.ghostId, startedAt]) // eslint-disable-line react-hooks/exhaustive-deps
  const { value: ref, maxes } = useMemo(() => refFor(ex, d.sessions), [ex, d.sessions]); const prog = useMemo(() => calmTip(progressionFor(ex, d.sessions, d, e.sets), d), [ex, d.sessions, d.settings, d.location, e.sets.length]) // eslint-disable-line react-hooks/exhaustive-deps
  const labels = setLabels(e.sets); const nDone = e.sets.filter(x => x.done).length; const all = !!e.sets.length && nDone === e.sets.length; const step = stepFor(ex, d)
  const showPct = (ex?.showPct ?? d.settings.showPct) && !!ref && e.kind === 'weight'; const isTime = e.kind === 'time'; const isDist = e.kind === 'distance'; const noWeight = e.kind === 'bw' || isTime
  const openA = e.sets.filter(x => x.type === 'A' && !x.done); const took = !!prog && openA.length > 0 && openA.every(x => x.weight === prog.weight)
  const setup = [...(ex?.setup ?? []).map(x => [x.k, x.v].filter(Boolean).join(' ')), d.location?.setup[e.exerciseId]].filter(Boolean).join(', '); const cur = open ? e.sets.find(x => !x.done)?.id : undefined
  const lastDone = open && d.settings.rir ? [...e.sets].reverse().find(x => x.done && isWork(x) && x.rir == null && x.doneAt && Date.now() - x.doneAt < 15 * 60e3 && e.kind !== 'time' && e.kind !== 'distance') : undefined
  const u = unitFor(e.exerciseId); const last = g?.session.startedAt; const seen = useRef<Set<string> | null>(null); const fresh = (id: string) => !!seen.current && !seen.current.has(id); useEffect(() => { seen.current = new Set(e.sets.map(x => x.id)) })
  const finish = (id: string) => {
    const cur = active.get()?.exercises.find(x => x.id === e.id); const i = cur?.sets.findIndex(x => x.id === id) ?? -1; if (!cur || i < 0) return
    const x = cur.sets[i]; const ok = active.complete(e.id, id, { settings: d.settings, ex, ref, ghost: ghostSet(g, x.type, typeIndex(cur.sets, i)) })
    if (ok) { buzz(d.settings, 14); closePad() } else field(id, !noWeight && x.weight == null && e.kind !== 'bwplus' && !isDist ? 'weight' : isTime ? 'time' : isDist ? 'dist' : 'reps')
  }
  const field = (id: string, f: 'weight' | 'reps' | 'time' | 'dist') => {
    const cur = active.get()!.exercises.find(x => x.id === e.id)!; const i = cur.sets.findIndex(x => x.id === id); const x = cur.sets[i]; const p = ghostSet(g, x.type, typeIndex(cur.sets, i)); const lb = `${e.name}, Satz ${setLabels(cur.sets)[i]}`; const second = isTime ? 'time' : isDist ? 'dist' : 'reps'
    const pv = p?.[f]; const save = (v: number | null) => active.set(e.id, id, y => { y[f] = v; y.suggested = false; if (f === 'weight') { y.auto = false; if (v != null && ref) { y.ref = ref; y.pct = r2(pctFrom(ref, v)) } } })
    if (f === 'weight') pad.set({ id: `${id}:weight`, label: lb, unit: u, step: r2(toDisp(step, u)), value: x.weight == null ? null : r2(toDisp(x.weight, u)), onChange: v => save(v == null ? null : fromDisp(v, u)), nextLabel: 'Weiter', next: () => field(id, second),
      chips: [...(pv != null ? [{ label: `Zuvor ${w(pv, u)}`, value: r2(toDisp(pv, u)) }] : []), ...(prog && x.type === 'A' ? [{ label: `Vorschlag ${w(prog.weight, u)}`, value: r2(toDisp(prog.weight, u)) }] : []), { label: 'Prozent', run: () => { closePad(); set({ t: 'pct', sx: e.id }) } }, ...(usesBar(e.equipment) ? [{ label: 'Scheiben', run: () => { closePad(); set({ t: 'plates', sx: e.id, set: id }) } }] : [])] })
    else pad.set({ id: `${id}:${f}`, label: lb, unit: f === 'reps' ? (e.unilateral ? 'Wdh. je Seite' : 'Wdh.') : f === 'dist' ? 'm' : 'min', mode: f === 'time' ? 'clock' : 'int', step: f === 'time' ? 5 : f === 'dist' ? 5 : 1, value: x[f] ?? null, onChange: save, nextLabel: x.done ? 'Fertig' : 'Satz fertig', next: x.done ? undefined : () => finish(id), chips: [...(pv != null ? [{ label: `Zuvor ${f === 'time' ? clock(pv) : num(pv)}`, value: pv }] : []), ...(f === 'reps' && x.repMax ? [{ label: `Ziel ${x.repMax}`, value: x.repMax }] : [])] })
  }
  const addSet = () => active.ex(e.id, y => { const l = [...y.sets].reverse().find(isWork); y.sets.push({ id: uid(), type: l?.type === 'W' || !l ? 'A' : l.type === 'D' ? 'D' : 'A', done: false, weight: l?.weight ?? null, reps: null, suggested: true, repMin: l?.repMin, repMax: l?.repMax }) })
  return <Card aria-label={e.name}>
    <div className="flex items-start"><button className="flex-1 min-w-0 text-left pl-[18px] py-4" aria-expanded={open} onClick={() => active.update(x => { x.focus = open ? null : e.id })}>
      <span className={`block tracking-[-.02em] font-medium leading-tight ${open ? 'text-[21px]' : 'text-[17px]'}`} style={{ transition: 'font-size .22s var(--ease)' }}>{e.name}</span>
      <span className="sub block mt-1">{open ? (last ? `Letztes Training ${ago(last)}${maxes.max && e.kind === 'weight' ? `, Rekord ${kg(maxes.max, u)}` : ''}` : 'Zum ersten Mal') : all ? `${plural(nDone, 'Satz', 'Sätze')} erledigt` : `${nDone} von ${plural(e.sets.length, 'Satz', 'Sätzen')}${g ? `, zuletzt ${fmtSet(ghostSet(g, 'A', 0) ?? g.ex.sets.filter(x => x.done)[0], e.kind, u)}` : ''}`}</span></button>
      {open ? <IconBtn label={`Optionen für ${e.name}`} className="mt-2 mr-1.5" onClick={() => set({ t: 'menu', sx: e.id })}><Ellipsis size={20} strokeWidth={1.6} /></IconBtn> : all ? <span className="tick on !w-7 !h-7 !m-0 !mt-[18px] !mr-4"><Check size={15} strokeWidth={2.4} /></span> : <ChevronDown size={18} className="opacity-40 mt-[23px] mr-[18px]" />}</div>
    <div className={`expand ${open ? 'open' : ''}`}><div inert={!open}>
      {(setup || ex?.notes || e.note) && <button className="block w-full text-left px-[18px] pb-3 -mt-1 text-[13.5px] text-[var(--sand-ink)] whitespace-pre-line" onClick={() => set({ t: 'menu', sx: e.id })}>{[setup, ex?.notes, e.note].filter(Boolean).join('\n')}</button>}
      {e.warmed && e.sets.some(x => x.type === 'W' && !x.done) && <p className="sub px-[18px] pb-2.5 -mt-1">{e.warmed} ist schon warm, ein Aufwärmsatz genügt.</p>}
      {usesBar(e.equipment) && !!e.sets.length && <p className="px-[18px] pb-2 text-[12.5px] text-[var(--ink-3)]">Gesamtgewicht inkl. Stange</p>}
      {prog && openA.length > 0 && <button className="tipline press" onClick={() => set({ t: 'tip', sx: e.id })} aria-label={`Gewichtsvorschlag ${kg(prog.weight, u)}`}><span className="mono text-[16px]">{kg(prog.weight, u)}</span><span className="text-[var(--ink-2)]">{took ? 'als Vorschlag eingetragen' : <><span style={{ color: prog.kind === 'up' ? 'var(--accent)' : 'var(--sand-ink)' }}>{signed(r2(toDisp(prog.delta, u)))} {u}</span> empfohlen</>}</span></button>}
      {!!e.sets.length && <div className="sets text-center text-[12.5px] text-[var(--ink-3)] pb-1 px-1.5"><span>Satz</span><span>{e.ghostId && last ? dateFull(last).slice(0, 6) : 'Letztes Mal'}</span>{noWeight ? <span /> : <UnitTap u={u} sign={e.kind === 'assist' ? '−' : e.kind === 'bwplus' ? '+' : ''} name={e.name} set={v => { closePad(); if (ex) void switchUnit(ex, v, d) }} />}<span>{isTime ? 'Zeit' : isDist ? 'm' : 'WH'}</span><span /></div>}
      <div className="rows">{e.sets.map((x, i) => <SetRow key={x.id} fresh={fresh(x.id)} now={x.id === cur} best={e.kind === 'weight' && maxes.max != null && x.done && isWork(x) && (x.weight ?? 0) > maxes.max && !e.sets.slice(0, i).some(y => y.done && isWork(y) && (y.weight ?? 0) >= (x.weight ?? 0))} e={e} x={x} label={labels[i]} prev={ghostSet(g, x.type, typeIndex(e.sets, i))} pct={showPct && x.weight != null ? pctFrom(ref!, x.weight) : null} noWeight={noWeight} field={field} finish={() => (x.done ? active.set(e.id, x.id, y => { y.done = false; y.doneAt = null }) : finish(x.id))} openType={() => set({ t: 'type', sx: e.id, set: x.id })} />)}</div>
      {lastDone && <div className="flex items-center gap-1.5 px-[18px] pt-3" role="group" aria-label="Noch mögliche Wiederholungen"><span className="sub flex-1">Noch mögliche Wdh.?</span>{[0, 1, 2, 3, 4].map(n => <button key={n} className="w-10 h-10 rounded-full bg-white/[.08] press" aria-label={n === 4 ? '4 oder mehr' : String(n)} onClick={() => active.set(e.id, lastDone.id, y => { y.rir = n })}>{n === 4 ? '4+' : n}</button>)}</div>}
      <div className="flex items-center gap-1.5 px-3 py-3"><button className="chip press flex-1 justify-center !min-h-[44px] text-[var(--ink)]" onClick={addSet}><Plus size={16} />Satz</button>{e.kind === 'weight' && <IconBtn label="Prozentrechner" className="bg-white/[.07]" onClick={() => set({ t: 'pct', sx: e.id })}><Percent size={17} strokeWidth={1.7} /></IconBtn>}{usesBar(e.equipment) && <IconBtn label="Scheibenrechner" className="bg-white/[.07]" onClick={() => set({ t: 'plates', sx: e.id, set: (e.sets.find(x => !x.done) ?? e.sets[e.sets.length - 1])?.id ?? '' })}><Disc3 size={18} strokeWidth={1.6} /></IconBtn>}{g && e.sets.some(x => !x.done) && <IconBtn label="Werte vom letzten Mal vorschlagen" className="bg-white/[.07]" onClick={() => { active.update(y => { y.exercises = y.exercises.map(z => (z.id === e.id ? fillFromGhost(z, g) : z)) }); toast('Werte als Vorschlag eingetragen') }}><History size={17} strokeWidth={1.7} /></IconBtn>}</div>
    </div></div>
  </Card>
})
/** Einheit antippen und wechseln. Die Fläche ist größer als die Schrift, sonst ändert sich nichts am Aussehen. */
function UnitTap({ u, sign, name, set }: { u: Unit; sign: string; name: string; set: (u: Unit) => void }) {
  return <button className="press relative self-center text-[var(--ink-2)] before:absolute before:-inset-x-3 before:-inset-y-3.5 before:content-['']" aria-label={`${name}: Gewicht in ${u === 'kg' ? 'Kilogramm' : 'Pfund'}, auf ${u === 'kg' ? 'Pfund' : 'Kilogramm'} wechseln`} onClick={() => set(u === 'kg' ? 'lb' : 'kg')}><span className="border-b border-dotted border-[rgba(233,232,225,.45)] pb-px">{sign}{u}</span></button>
}
function SetRow({ fresh, now, best, e, x, label, prev, pct, noWeight, field, finish, openType }: { fresh: boolean; now: boolean; best: boolean; e: SessionExercise; x: WSet; label: string; prev?: WSet; pct: number | null; noWeight: boolean; field: (id: string, f: 'weight' | 'reps' | 'time' | 'dist') => void; finish: () => void; openType: () => void }) {
  const u = unitFor(e.exerciseId); const p = usePadId(); const second = e.kind === 'time' ? 'time' : e.kind === 'distance' ? 'dist' : 'reps'; const el = useRef<HTMLDivElement>(null); const on = p?.startsWith(x.id)
  useEffect(() => { if (!on) return; const t = setTimeout(() => { const b = el.current?.getBoundingClientRect(); const h = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--pad')) || 320; if (b && b.bottom > innerHeight - h - 78) scrollBy({ top: b.bottom - (innerHeight - h - 78), behavior: 'smooth' }) }, 60); return () => clearTimeout(t) }, [on])
  const dW = prev?.weight != null && x.weight != null && !noWeight ? r2(toDisp(x.weight - prev.weight, u)) : 0; const dR = prev?.reps != null && x.reps != null ? x.reps - prev.reps : 0
  const show = (x.done || !x.suggested) && (dW || dR); const good = e.kind === 'assist' ? dW < 0 : dW > 0
  const wv = x.weight ?? null; const sv = x[second] ?? null; const f2 = (v: number) => (second === 'time' ? clock(v) : num(v, 0))
  const born = useRef(fresh); return <div className={born.current ? 'grow' : ''}><div className="min-h-0"><Swipe label="Entfernen" onDelete={() => { const at = e.sets.findIndex(y => y.id === x.id); active.ex(e.id, y => { y.sets = y.sets.filter(z => z.id !== x.id) }); toast(`Satz ${label} entfernt`, () => active.ex(e.id, y => { y.sets.splice(at, 0, x) })) }}>
    <div ref={el} className={`sets setrow px-1.5 ${x.type === 'W' ? 'warm' : ''} ${now ? 'now' : ''} ${x.done ? 'done' : ''}`} aria-current={now || undefined} data-testid={`set-${label}`}>
      <button className={`h-[54px] mono text-[17px] t-${x.type}`} onClick={openType} aria-label={`Satz ${label}, ${SET_TYPES.find(t => t.id === x.type)!.label}. Typ ändern`}>{label}{x.note ? <span className="block text-[9px] leading-none opacity-70">Notiz</span> : null}</button>
      <span className="text-center leading-tight min-w-0"><span className="mono text-[14.5px] text-[var(--ink-2)] block truncate">{prev ? fmtSet(prev, e.kind, u) : x.repMax ? <span className="dim font-sans">{x.repMin && x.repMin !== x.repMax ? `${x.repMin}–${x.repMax}` : x.repMax} Wdh.</span> : '–'}</span>{best ? <span className="bump block text-[12px] text-[var(--accent)]">Neuer Rekord</span> : show ? <span className="bump block text-[12px]" key={`${dW}${dR}`} style={{ color: (dW ? good : dR > 0) ? 'var(--accent)' : 'var(--ink-3)' }}>{dW ? `${signed(dW)} ${u}` : `${signed(dR)} Wdh.`}</span> : null}</span>
      {noWeight ? <span /> : <button data-pad className={`cell ${p === `${x.id}:weight` ? 'act' : ''} ${wv == null || (x.suggested && !x.done) ? 'ghost' : ''}`} aria-label={`Gewicht Satz ${label}`} onClick={() => field(x.id, 'weight')}><span>{wv != null ? w(wv, u) : prev?.weight != null ? w(prev.weight, u) : '–'}</span>{pct != null ? <small>{num(pct, 0)} %</small> : x.type === 'W' && x.pct && wv == null ? <small>{num(x.pct, 0)} %</small> : x.type === 'W' && x.pct && !x.done ? <small>{num(x.pct, 0)} %</small> : null}</button>}
      <button data-pad className={`cell ${p === `${x.id}:${second}` ? 'act' : ''} ${sv == null || (x.suggested && !x.done) ? 'ghost' : ''} ${noWeight ? 'col-start-4' : ''}`} aria-label={`${second === 'reps' ? 'Wiederholungen' : second === 'time' ? 'Zeit' : 'Distanz'} Satz ${label}`} onClick={() => field(x.id, second)}>{sv != null ? f2(sv) : prev?.[second] != null ? f2(prev[second]!) : '–'}</button>
      <button className="h-[54px]" aria-pressed={x.done} aria-label={x.done ? `Satz ${label} wieder öffnen` : `Satz ${label} abschließen`} onClick={finish}><span className={`tick ${x.done ? 'on' : ''}`}><Check size={18} strokeWidth={2.2} style={{ opacity: x.done || now ? 1 : setReady(x, e.kind) || prev ? 0.75 : 0.25 }} /></span></button>
    </div></Swipe></div></div>
}
function SetSheet({ s, e, id, onClose, openPlates }: { s: Session; e: SessionExercise; id: string; onClose: () => void; openPlates: () => void }) {
  const d = useData(); const i = e.sets.findIndex(x => x.id === id); const x = e.sets[i]; if (!x) return null
  const move = (k: number) => active.ex(e.id, y => { const j = i + k; if (j < 0 || j >= y.sets.length) return; [y.sets[i], y.sets[j]] = [y.sets[j], y.sets[i]] }); const ex = d.exercises.get(e.exerciseId)
  const setType = (t: SetType) => { active.set(e.id, id, y => { y.type = t; if (t !== 'W') y.auto = false }); buzz(d.settings); onClose() }
  return <Sheet title={x.type === 'W' ? `Aufwärmsatz ${setLabels(e.sets)[i]}` : `Satz ${setLabels(e.sets)[i]}`} sub={e.name} onClose={onClose}>
    {x.type === 'W' && x.pct != null && x.ref ? <p className="sub mb-3 -mt-1">{num(x.pct, 0)} % heißt {num(x.pct, 0)} Prozent von {kg(x.ref, unitFor(e.exerciseId))}, {refFor(ex, d.sessions).value ? 'deinem Maximalgewicht' : 'deinem Arbeitsgewicht vom letzten Mal'}{x.weight != null ? `. Gerundet auf ${kg(x.weight, unitFor(e.exerciseId))}, so viel lässt sich auflegen` : ''}. Aufwärmsätze zählen nicht für Rekorde und Steigerung.</p> : null}
    <div className="rows -mx-[18px]">{SET_TYPES.map(t => <button key={t.id} className="row" aria-pressed={x.type === t.id} onClick={() => setType(t.id)}><span className={`mono w-6 text-center text-[17px] t-${t.id}`}>{t.id}</span><span className="flex-1">{t.label}</span><span className="sub">{clock(d.settings.rest[t.id])} Pause</span>{x.type === t.id && <Check size={17} className="text-[var(--accent)]" />}</button>)}</div>
    <div className="grid grid-cols-4 gap-2 mt-4 text-[12.5px]">{([['Hoch', ArrowUp, () => move(-1), i === 0], ['Runter', ArrowDown, () => move(1), i === e.sets.length - 1], ['Doppeln', Copy, () => { active.ex(e.id, y => { y.sets.splice(i + 1, 0, { ...x, id: uid(), done: false, doneAt: null, restActual: null, suggested: true }) }); onClose() }, false], ['Entfernen', Trash2, () => { active.ex(e.id, y => { y.sets.splice(i, 1) }); onClose(); toast('Satz entfernt', () => active.ex(e.id, y => { y.sets.splice(i, 0, x) })) }, false]] as const).map(([l, I, f, dis]) => <button key={l} disabled={dis} className="press rounded-2xl bg-white/[.07] h-[62px] grid place-items-center content-center gap-1" onClick={f}><I size={18} strokeWidth={1.6} />{l}</button>)}</div>
    <div className="rows -mx-[18px] mt-3"><div className="row"><span className="flex-1">Pause nach diesem Satz</span><Num label="Pause nach diesem Satz" mode="clock" step={15} value={x.rest ?? restSeconds(x, e, ex, d.settings, refFor(ex, d.sessions).value)} set={v => active.set(e.id, id, y => { y.rest = v })} /></div>{usesBar(e.equipment) && <Row label="Scheiben berechnen" onClick={openPlates} />}</div>
    <div className="mt-3"><Text label="Notiz zum Satz" placeholder="Notiz zum Satz" value={x.note ?? ''} set={v => active.set(e.id, id, y => { y.note = v })} /></div>{s.rest?.setId === id && null}
  </Sheet>
}
function ExMenu({ s, e, ex, go: open, onClose }: { s: Session; e: SessionExercise; ex?: Exercise; go: (o: Open) => void; onClose: () => void }) {
  const d = useData(); const i = s.exercises.findIndex(x => x.id === e.id); const next = s.exercises[i + 1]; const r = refFor(ex, d.sessions); const hasW = e.sets.some(x => x.type === 'W')
  const move = (k: number) => active.update(x => { const j = i + k; if (j < 0 || j >= x.exercises.length) return; [x.exercises[i], x.exercises[j]] = [x.exercises[j], x.exercises[i]]; x.exercises = tidySupersets(x.exercises) })
  const link = () => { active.update(x => { const a = x.exercises[i]; const b = x.exercises[i + 1]; if (a.superset) { const g = a.superset; const grp = x.exercises.filter(y => y.superset === g); a.superset = null; if (grp.length <= 2) grp.forEach(y => { y.superset = null }) } else if (b) { const g = b.superset ?? uid(); a.superset = g; b.superset = g } }); onClose() }
  return <Sheet title={e.name} sub={[e.primary, e.equipment].join(', ')} onClose={onClose}>
    {ex && <Text label="Geräteeinstellung" placeholder="Geräteeinstellung, zum Beispiel Sitzhöhe 4" value={d.location ? d.location.setup[ex.id] ?? '' : ex.notes ?? ''} set={v => (d.location ? void db.locations.update(d.location.id, { setup: { ...d.location.setup, [ex.id]: v } }) : void db.exercises.update(ex.id, { notes: v }))} />}{ex && <p className="sub mt-1.5 mb-3 px-1">{d.location ? `Bleibt für ${d.location.name} gespeichert und erscheint beim nächsten Mal.` : 'Erscheint beim nächsten Mal wieder.'}</p>}
    <Text label="Notiz zur Übung heute" placeholder="Notiz nur für heute" value={e.note ?? ''} set={v => active.ex(e.id, y => { y.note = v })} />
    <div className="rows -mx-[18px] mt-2">
      <Row icon={<Repeat2 size={18} strokeWidth={1.6} />} label="Übung ersetzen" sub="Wenn das Gerät besetzt ist" onClick={() => open({ t: 'swap', sx: e.id })} />
      {e.kind === 'weight' && <Row icon={<Percent size={18} strokeWidth={1.6} />} label="Maximalgewicht" sub={r.value ? REF_LABEL[r.source] : 'Noch nicht festgelegt'} value={<span className="mono">{kg(r.value, unitFor(e.exerciseId))}</span>} onClick={() => open({ t: 'ref', sx: e.id })} />}
      {e.kind === 'weight' && ex && <Row icon={<Plus size={18} strokeWidth={1.6} />} label={hasW ? 'Aufwärmsätze entfernen' : 'Aufwärmsätze einfügen'} sub={hasW ? 'Erledigte bleiben erhalten' : ex.warmup?.steps.length ? ex.warmup.steps.map(x => `${x.pct} %`).join(', ') : '30 % und 60 % deines Gewichts'} chevron={false} onClick={() => { if (hasW) active.ex(e.id, y => { y.sets = y.sets.filter(x => x.type !== 'W' || x.done) }); else { active.ex(e.id, y => { y.sets.unshift(...warmupsFor(ex, d)) }); if (!warmBase(ex, d).value) toast('Lege ein Maximalgewicht fest, dann werden die Gewichte berechnet') } onClose() }} />}
      {hasW && ex && <Row icon={<Plus size={18} strokeWidth={1.6} />} label="Einen Aufwärmsatz dazu" chevron={false} onClick={() => { active.ex(e.id, y => { const k = y.sets.map(x => x.type).lastIndexOf('W'); const p = y.sets[k]; const b = warmBase(ex, d).value; const pct = Math.min(90, (p?.pct ?? 40) + 15); y.sets.splice(k + 1, 0, { id: uid(), type: 'W', done: false, reps: Math.max(1, Math.round((p?.reps ?? 8) * 0.6)), rest: p?.rest ?? 60, pct: b ? pct : null, ref: b, auto: !!b, suggested: true, weight: b ? fitLoad(ex, (b * pct) / 100, d) : null }) }); onClose() }} />}
      <Row icon={<History size={18} strokeWidth={1.6} />} label="Vergleichstraining wählen" onClick={() => open({ t: 'ghost', sx: e.id })} />
      <Row icon={<Timer size={18} strokeWidth={1.6} />} label="Satzpause" value={clock(e.rest ?? ex?.rest ?? d.settings.rest.A)} onClick={() => open({ t: 'rest', sx: e.id })} />
      {(e.superset || next) && <Row icon={e.superset ? <Unlink2 size={18} strokeWidth={1.6} /> : <Link2 size={18} strokeWidth={1.6} />} label={e.superset ? 'Aus Supersatz lösen' : `Supersatz mit ${next.name}`} chevron={false} onClick={link} />}
      <Row icon={<NotebookPen size={18} strokeWidth={1.6} />} label="Verlauf, Technik und Einstellungen" onClick={() => go(`/uebung/${e.exerciseId}`)} />
    </div>
    <div className="grid grid-cols-3 gap-2 mt-3 text-[13px]">{([['Hoch', ArrowUp, () => move(-1), i === 0], ['Runter', ArrowDown, () => move(1), !next], ['Entfernen', Trash2, () => { active.update(x => { x.exercises.splice(i, 1); x.exercises = tidySupersets(x.exercises); if (x.focus === e.id) x.focus = x.exercises[Math.min(i, x.exercises.length - 1)]?.id ?? null }); onClose(); toast(`${e.name} entfernt`, () => active.update(x => { x.exercises.splice(i, 0, e); x.focus = e.id })) }, false]] as const).map(([l, I, f, dis]) => <button key={l} disabled={dis} className="press rounded-2xl bg-white/[.07] h-[58px] grid place-items-center content-center gap-1" onClick={f}><I size={18} strokeWidth={1.6} />{l}</button>)}</div>
  </Sheet>
}
/** Erklärung zum Vorschlag. Übernommen wird nur auf Wunsch, jeder Wert bleibt änderbar. */
function TipSheet({ e, onClose }: { e: SessionExercise; onClose: () => void }) {
  const d = useData(); const ex = d.exercises.get(e.exerciseId); const p = calmTip(progressionFor(ex, d.sessions, d, e.sets), d); if (!p || !ex) return null
  const take = () => { active.ex(e.id, y => y.sets.forEach(x => { if (x.type === 'A' && !x.done) { x.weight = p.weight; x.suggested = true; x.auto = false } })); onClose() }
  return <Sheet title={kg(p.weight, unitFor(ex.id))} sub={`${signed(r2(toDisp(p.delta, unitFor(ex.id))))} ${unitFor(ex.id)} für ${e.name}`} onClose={onClose}><p className="leading-relaxed text-[15.5px]">{p.why}</p><p className="sub mt-3">Zuletzt {p.last}. Aufwärmsätze zählen dabei nicht mit.</p><div className="grid gap-2 mt-5"><Btn onClick={take}>Für offene Sätze übernehmen</Btn><button className="link" onClick={() => { void db.exercises.update(ex.id, { prog: { ...(ex.prog ?? { repMin: 6, repMax: 8, sets: 3, step: stepFor(ex, d) }), enabled: false } }); onClose(); toast('Für diese Übung kommt kein Vorschlag mehr', () => db.exercises.update(ex.id, { prog: ex.prog })) }}>Bei dieser Übung nichts mehr vorschlagen</button></div></Sheet>
}
function SwapSheet({ s, e, onClose }: { s: Session; e: SessionExercise; onClose: () => void }) {
  const d = useData(); const ex = d.exercises.get(e.exerciseId); const tpl = d.templates.find(t => t.id === s.templateId); const slot = tpl?.items.find(i => i.exerciseId === e.exerciseId); const [keep, setKeep] = useState<'heute' | 'immer'>('heute'); const [all, setAll] = useState(!ex)
  const used = useMemo(() => { const m = new Map<string, number>(); d.sessions.forEach(x => x.exercises.forEach(y => m.set(y.exerciseId, (m.get(y.exerciseId) ?? 0) + 1))); return m }, [d.sessions])
  const alt = ex ? alternatives(ex, d.exList, { location: d.location, used, skip: s.exercises.map(x => x.exerciseId) }) : []
  const pick = async (n: Exercise) => {
    const old = structuredClone(s.exercises); const focus = s.focus; const x = makeExercise(n, d); active.update(y => replaceExercise(y, e.id, x))
    if (keep === 'immer' && tpl && slot) await db.templates.update(tpl.id, { items: tpl.items.map(i => (i.id === slot.id ? { ...i, exerciseId: n.id, sets: i.sets.map(q => ({ ...q, weight: null })) } : i)) })
    onClose(); toast(keep === 'immer' && slot ? `${n.de} auch in der Vorlage ersetzt` : `${n.de} für heute`, async () => { active.update(y => { y.exercises = old; y.focus = focus }); if (keep === 'immer' && tpl) await db.templates.update(tpl.id, { items: tpl.items }) })
  }
  return <Sheet tall={all} title={all ? 'Andere Übung wählen' : 'Übung ersetzen'} sub={e.name} onClose={onClose}>{slot && <div className="mb-3"><Seg label="Geltung" value={keep} set={setKeep} options={[['heute', 'Nur heute'], ['immer', 'Auch in der Vorlage']]} /></div>}
    {all ? <Picker onPick={n => void pick(n)} /> : <><div className="rows -mx-[18px]">{alt.map(a => <Row key={a.ex.id} label={a.ex.de} sub={a.why} value={used.get(a.ex.id) ? <span className="sub">{`${used.get(a.ex.id)} Mal trainiert`}</span> : undefined} chevron onClick={() => void pick(a.ex)} />)}{!alt.length && <p className="sub px-[18px] py-4">Mit den Geräten an diesem Ort gibt es keine passende Alternative.</p>}</div><button className="link w-full text-center mt-2" onClick={() => setAll(true)}>Andere Übung wählen</button></>}</Sheet>
}
function GhostSheet({ s, e, onClose }: { s: Session; e: SessionExercise; onClose: () => void }) {
  const d = useData(); const l = ghosts(d.sessions, e.exerciseId, s.startedAt).slice(0, 40); const prs = useMemo(() => new Set(records(d.sessions).filter(r => r.exerciseId === e.exerciseId).map(r => r.sessionId)), [d.sessions, e.exerciseId])
  return <Sheet title="Vergleichstraining" sub={e.name} onClose={onClose}>{!l.length ? <p className="sub py-3">Sobald du {e.name} einmal trainiert hast, kannst du dich hier mit jeder früheren Einheit vergleichen.</p> : <div className="rows -mx-[18px]">{l.map((g, i) => <button key={g.session.id} className="row" onClick={() => { active.ex(e.id, y => { y.ghostId = i ? g.session.id : null }); onClose() }}><span className="flex-1 min-w-0"><span className="block">{dateFull(g.session.startedAt)}<span className="sub ml-2">{i === 0 ? 'letztes Training' : ago(g.session.startedAt)}{prs.has(g.session.id) ? ', Rekord' : ''}</span></span><SetLine sets={g.ex.sets.filter(x => x.done && isWork(x))} kind={e.kind} u={unitFor(e.exerciseId)} /></span>{(e.ghostId ? e.ghostId === g.session.id : i === 0) && <Check size={17} className="text-[var(--accent)]" />}</button>)}</div>}</Sheet>
}
