import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Check, ChevronDown, Copy, Disc3, Ellipsis, Flag, History, Link2, NotebookPen, Pause, Percent, Play, Plus, Repeat2, Timer, Trash2, Unlink2, X } from 'lucide-react'
import type { Exercise, Session, SessionExercise, SetType, WSet } from '../lib/types'
import { useData, checkAwards } from '../lib/data'
import { active, fillFromGhost, makeExercise, progressionFor, refFor, restSeconds, setReady, stepFor, tidySupersets, useActive, usesBar } from '../lib/active'
import { elapsed, isWork, pctFrom, r2, REF_LABEL, SET_TYPES, setLabels, typeIndex } from '../lib/calc'
import { ghosts, ghostSet, records, type Ghost } from '../lib/stats'
import { ago, clock, dateFull, dayKey, fromDisp, hms, kg, num, plural, signed, toDisp, uid, unitLabel, w } from '../lib/format'
import { linkPlan } from '../lib/plan'
import { buzz } from '../lib/effects'
import { ask, closePad, confirmDelete, go, pad, toast, useNow, useStore } from '../ui/store'
import { Btn, Card, Header, IconBtn, Num, Page, Row, Sheet, Swipe, Text } from '../ui/kit'
import { RestDock } from '../ui/rest'
import { fmtSet, PercentSheet, PlateSheet, RefSheet, SetLine, warmupsFor } from '../ui/tools'
import { Picker } from '../ui/picker'
import { reveal } from '../ui/plaque'
import { LiveEndurance } from './LiveEndurance'

type Open = { t: 'type' | 'plates'; sx: string; set: string } | { t: 'menu' | 'pct' | 'ref' | 'swap' | 'ghost' | 'warm' | 'rest'; sx: string } | { t: 'add' | 'more' | 'note' } | null

export async function finishSession(): Promise<Session | null> {
  const s = await active.finish(); if (!s) return null
  await linkPlan({ planId: s.planId, day: dayKey(s.startedAt), templateId: s.templateId, sport: s.sport, sessionId: s.id })
  reveal.show(await checkAwards())
  return s
}
function Clock({ s }: { s: Session }) { const now = useNow(); return <span className="mono text-[17px] font-medium" role="timer" aria-label="Trainingszeit">{hms(elapsed(s, now))}</span> }

export default function SessionScreen() {
  const s = useActive(); const ready = active.ready()
  useEffect(() => { if (ready && !s) go('/training', true) }, [ready, s])
  if (!s) return null
  return s.sport === 'strength' ? <Strength s={s} /> : <LiveEndurance s={s} />
}
function Strength({ s }: { s: Session }) {
  const d = useData(); const [o, setO] = useState<Open>(null); const close = () => setO(null); const typing = useStore(pad)
  const refs = useRef(new Map<string, HTMLDivElement>()); const first = useRef(true)
  // Nur bei Wechsel der Übung scrollen, beim Öffnen direkt zur zuletzt bearbeiteten
  useEffect(() => { const el = s.focus ? refs.current.get(s.focus) : null; if (el) setTimeout(() => window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - 92 - (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-t')) || 0), behavior: first.current ? 'instant' : 'smooth' }), first.current ? 0 : 290); first.current = false }, [s.focus])
  const sx = o && 'sx' in o ? s.exercises.find(e => e.id === o.sx) : undefined; const lib = sx && d.exercises.get(sx.exerciseId)
  const open = s.exercises.reduce((n, e) => n + e.sets.filter(x => !x.done).length, 0); const doneSets = s.exercises.reduce((n, e) => n + e.sets.filter(x => x.done).length, 0)
  const finEx = s.exercises.filter(e => e.sets.length && e.sets.every(x => x.done)).length
  const discard = async () => { if (await confirmDelete('Training verwerfen?', 'Alle Eingaben dieser Einheit werden gelöscht.', 'Verwerfen')) { const old = await active.discard(); go('/training', true); toast('Training verworfen', async () => { if (old) { await active.start({ ...old, status: 'active' }); go('/session') } }) } }
  const end = async () => {
    closePad()
    if (!doneSets) { const r = await ask({ title: 'Noch kein Satz erledigt', text: 'Ohne erledigten Satz gibt es nichts zu speichern.', actions: [{ label: 'Weiter trainieren', value: 'go', kind: 'main' }, { label: 'Training verwerfen', value: 'x', kind: 'rust' }] }); if (r === 'x') { await active.discard(); go('/training', true) } return }
    if (open) {
      const r = await ask({ title: open === 1 ? 'Ein Satz ist noch offen' : `${open} Sätze sind noch offen`, actions: [{ label: 'Weiter trainieren', value: 'go', kind: 'main' }, { label: 'Offene Sätze entfernen und beenden', value: 'rm', kind: 'soft' }, { label: 'Trotzdem abschließen', value: 'keep', kind: 'soft' }] })
      if (r === 'rm') active.update(x => { x.exercises.forEach(e => { e.sets = e.sets.filter(y => y.done) }); x.exercises = x.exercises.filter(e => e.sets.length) }); else if (r !== 'keep') return
    } else if ((await ask({ title: 'Training beenden?', actions: [{ label: 'Beenden und speichern', value: 'y', kind: 'main' }, { label: 'Weiter trainieren', value: 'n', kind: 'soft' }] })) !== 'y') return
    const r = await finishSession(); if (r) go(`/log/${r.id}/fertig`, true)
  }
  const add = (ex: Exercise) => { const n = makeExercise(ex, d); active.update(x => { x.exercises.push(n); x.focus = n.id }); close() }
  return <Page docked>
    <Header left={<button className="pill press" aria-label="Training minimieren" onClick={() => go('/')}><ChevronDown size={21} strokeWidth={1.7} /></button>} title={<span className="text-[21px] tracking-[-.03em]">{s.name}.</span>} right={<button className="pill press !px-4 gap-2" onClick={() => (s.pausedAt ? active.resume() : active.pause())} aria-label={s.pausedAt ? 'Training fortsetzen' : 'Training pausieren'}>{s.pausedAt ? <Play size={14} fill="currentColor" strokeWidth={0} /> : <Pause size={14} fill="currentColor" strokeWidth={0} className="opacity-60" />}<Clock s={s} /></button>} />
    <div className="flex items-center justify-between mb-2.5 mt-1 px-1"><span className="sub">{s.pausedAt ? 'Training pausiert' : `${finEx} von ${plural(s.exercises.length, 'Übung', 'Übungen')}, ${plural(doneSets, 'Satz', 'Sätze')} erledigt`}</span><IconBtn label="Mehr zum Training" className="-mr-2 -my-2" onClick={() => setO({ t: 'more' })}><Ellipsis size={20} strokeWidth={1.6} /></IconBtn></div>
    {!s.exercises.length && <Card className="px-6 py-8"><p className="h3">Womit beginnst du?</p><p className="sub mt-1">Füge die erste Übung hinzu. Das fertige Training kannst du danach als Vorlage speichern.</p></Card>}
    <div className="grid gap-2.5">{s.exercises.map((e, i) => <div key={e.id} className={e.superset && s.exercises[i - 1]?.superset === e.superset ? '-mt-[7px]' : ''} ref={n => { if (n) refs.current.set(e.id, n); else refs.current.delete(e.id) }}>
      {e.superset && s.exercises[i - 1]?.superset !== e.superset && <div className="flex items-center gap-2 sub ml-3 mb-1.5"><Link2 size={14} />Supersatz</div>}
      <ExerciseCard s={s} e={e} open={s.focus === e.id} set={setO} />
    </div>)}</div>
    <div className="grid grid-cols-2 gap-2.5 mt-4"><button className="btn glass press !rounded-full" onClick={() => setO({ t: 'add' })}><Plus size={18} strokeWidth={1.7} />Übung</button><Btn onClick={end}><Flag size={17} strokeWidth={1.8} />Beenden</Btn></div>
    {s.rest && <RestDock />}
    {o?.t === 'add' && <Sheet title="Übung hinzufügen" onClose={close}><Picker onPick={add} onNew={n => { close(); go(`/uebung/neu?name=${encodeURIComponent(n)}&session=1`) }} /></Sheet>}
    {o?.t === 'swap' && sx && <Sheet title="Übung tauschen" sub={`${sx.name} ersetzen. Erledigte Sätze bleiben nur bei leerer Übung unberührt.`} onClose={close}><Picker onPick={async ex => { if (sx.sets.some(x => x.done) && !(await confirmDelete(`${sx.name} tauschen?`, 'Die erledigten Sätze dieser Übung gehen dabei verloren.', 'Tauschen'))) return; const n = makeExercise(ex, d); active.update(x => { const k = x.exercises.findIndex(y => y.id === sx.id); n.superset = sx.superset; x.exercises[k] = n; x.focus = n.id }); close() }} /></Sheet>}
    {o?.t === 'pct' && sx && <PercentSheet exerciseId={sx.exerciseId} sxId={sx.id} onClose={close} />}
    {o?.t === 'ref' && lib && <RefSheet ex={lib} onClose={close} />}
    {o?.t === 'plates' && sx && <PlateSheet exercise={lib} sxId={sx.id} setId={o.set} weight={sx.sets.find(x => x.id === o.set)?.weight ?? ghostSet(ghosts(d.sessions, sx.exerciseId)[0], 'A', 0)?.weight ?? refFor(lib, d.sessions).value} onClose={close} />}
    {o?.t === 'type' && sx && <SetSheet s={s} e={sx} id={o.set} onClose={close} openPlates={() => setO({ t: 'plates', sx: sx.id, set: o.set })} />}
    {o?.t === 'menu' && sx && <ExMenu s={s} e={sx} ex={lib} go={setO} onClose={close} />}
    {o?.t === 'rest' && sx && <Sheet title="Satzpause" sub={sx.name} onClose={close}><div className="flex items-center justify-between py-2"><span>Pause zwischen Arbeitssätzen</span><Num label="Satzpause" mode="clock" step={15} value={sx.rest ?? lib?.rest ?? d.settings.rest.A} set={v => active.ex(sx.id, e => { e.rest = v })} /></div><p className="sub mt-2 mb-4">Gilt für dieses Training. Dauerhaft änderst du die Zeit in den Einstellungen der Übung.</p><Btn className="w-full" onClick={close}>Fertig</Btn></Sheet>}
    {o?.t === 'ghost' && sx && <GhostSheet s={s} e={sx} onClose={close} />}
    {(o?.t === 'more' || o?.t === 'note') && <Sheet title={`${s.name}.`} sub={`Gestartet um ${new Date(s.startedAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}`} onClose={close}>
      <Text area label="Notiz zum Training" placeholder="Notiz zum Training" value={s.notes ?? ''} set={v => active.update(x => { x.notes = v })} />
      <div className="rows -mx-[18px] mt-3"><Row icon={s.pausedAt ? <Play size={18} strokeWidth={1.6} /> : <Pause size={18} strokeWidth={1.6} />} label={s.pausedAt ? 'Training fortsetzen' : 'Training pausieren'} chevron={false} onClick={() => { if (s.pausedAt) active.resume(); else active.pause(); close() }} />
        <Row icon={<Timer size={18} strokeWidth={1.6} />} label="Später fortsetzen" sub="Pausiert die Zeit und schließt die Ansicht" chevron={false} onClick={() => { active.pause(); go('/') }} />
        <Row icon={<History size={18} strokeWidth={1.6} />} label="Alle Werte vom letzten Mal vorschlagen" sub="Füllt offene Sätze, erledigt ist damit noch nichts" chevron={false} onClick={() => { active.update(x => { x.exercises = x.exercises.map(e => fillFromGhost(e, pickGhost(d.sessions, e, x))) }); toast('Werte als Vorschlag eingetragen'); close() }} />
        <Row danger icon={<Trash2 size={18} strokeWidth={1.6} />} label="Training verwerfen" onClick={() => { close(); void discard() }} /></div></Sheet>}
    {typing && <div style={{ height: 'var(--pad)' }} />}
  </Page>
}
const pickGhost = (all: Session[], e: SessionExercise, s: Session): Ghost | undefined => { const g = ghosts(all, e.exerciseId, s.startedAt); return (e.ghostId && g.find(x => x.session.id === e.ghostId)) || g[0] }

function ExerciseCard({ s, e, open, set }: { s: Session; e: SessionExercise; open: boolean; set: (o: Open) => void }) {
  const d = useData(); const ex = d.exercises.get(e.exerciseId); const g = useMemo(() => pickGhost(d.sessions, e, s), [d.sessions, e.exerciseId, e.ghostId, s.startedAt]) // eslint-disable-line react-hooks/exhaustive-deps
  const { value: ref, maxes } = useMemo(() => refFor(ex, d.sessions), [ex, d.sessions]); const prog = useMemo(() => progressionFor(ex, d.sessions, d.settings), [ex, d.sessions, d.settings]); const [no, setNo] = useState(false)
  const labels = setLabels(e.sets); const nDone = e.sets.filter(x => x.done).length; const all = !!e.sets.length && nDone === e.sets.length; const step = stepFor(ex, d)
  const showPct = (ex?.showPct ?? d.settings.showPct) && !!ref && e.kind === 'weight'; const isTime = e.kind === 'time'; const isDist = e.kind === 'distance'; const noWeight = e.kind === 'bw' || isTime
  const openA = e.sets.filter(x => x.type === 'A' && !x.done); const showProg = prog && !no && openA.some(x => x.weight !== prog.weight) && openA.length > 0
  const setup = [...(ex?.setup ?? []).map(x => `${x.k} ${x.v}`), d.location?.setup[e.exerciseId]].filter(Boolean).join(', ')
  const last = g?.session.startedAt
  const finish = (id: string) => {
    const cur = active.get()?.exercises.find(x => x.id === e.id); const i = cur?.sets.findIndex(x => x.id === id) ?? -1; if (!cur || i < 0) return
    const x = cur.sets[i]; const ok = active.complete(e.id, id, { settings: d.settings, ex, ref, ghost: ghostSet(g, x.type, typeIndex(cur.sets, i)) })
    if (ok) { buzz(d.settings, 14); closePad() } else field(id, !noWeight && x.weight == null && e.kind !== 'bwplus' && !isDist ? 'weight' : isTime ? 'time' : isDist ? 'dist' : 'reps')
  }
  const field = (id: string, f: 'weight' | 'reps' | 'time' | 'dist') => {
    const cur = active.get()!.exercises.find(x => x.id === e.id)!; const i = cur.sets.findIndex(x => x.id === id); const x = cur.sets[i]; const p = ghostSet(g, x.type, typeIndex(cur.sets, i)); const lb = `${e.name}, Satz ${setLabels(cur.sets)[i]}`; const second = isTime ? 'time' : isDist ? 'dist' : 'reps'
    const pv = p?.[f]; const save = (v: number | null) => active.set(e.id, id, y => { y[f] = v; y.suggested = false; if (f === 'weight') { y.auto = false; if (v != null && ref) { y.ref = ref; y.pct = r2(pctFrom(ref, v)) } } })
    if (f === 'weight') pad.set({ id: `${id}:weight`, label: lb, unit: unitLabel(), step: r2(toDisp(step)), value: x.weight == null ? null : r2(toDisp(x.weight)), onChange: v => save(v == null ? null : fromDisp(v)), nextLabel: 'Weiter', next: () => field(id, second),
      chips: [...(pv != null ? [{ label: `Zuvor ${w(pv)}`, value: r2(toDisp(pv)) }] : []), ...(prog && x.type === 'A' ? [{ label: `Vorschlag ${w(prog.weight)}`, value: r2(toDisp(prog.weight)) }] : []), { label: 'Prozent', run: () => { closePad(); set({ t: 'pct', sx: e.id }) } }, ...(usesBar(e.equipment) ? [{ label: 'Scheiben', run: () => { closePad(); set({ t: 'plates', sx: e.id, set: id }) } }] : [])] })
    else pad.set({ id: `${id}:${f}`, label: lb, unit: f === 'reps' ? (e.unilateral ? 'Wdh. je Seite' : 'Wdh.') : f === 'dist' ? 'm' : 'min', mode: f === 'time' ? 'clock' : 'int', step: f === 'time' ? 5 : f === 'dist' ? 5 : 1, value: x[f] ?? null, onChange: save, nextLabel: x.done ? 'Fertig' : 'Satz fertig', next: x.done ? undefined : () => finish(id), chips: [...(pv != null ? [{ label: `Zuvor ${f === 'time' ? clock(pv) : num(pv)}`, value: pv }] : []), ...(f === 'reps' && x.repMax ? [{ label: `Ziel ${x.repMax}`, value: x.repMax }] : [])] })
  }
  const addSet = () => active.ex(e.id, y => { const l = [...y.sets].reverse().find(isWork); y.sets.push({ id: uid(), type: l?.type === 'W' || !l ? 'A' : l.type === 'D' ? 'D' : 'A', done: false, weight: l?.weight ?? null, reps: null, suggested: true, repMin: l?.repMin, repMax: l?.repMax }) })
  return <Card aria-label={e.name}>
    <div className="flex items-start"><button className="flex-1 min-w-0 text-left pl-[18px] py-4" aria-expanded={open} onClick={() => active.update(x => { x.focus = open ? null : e.id })}>
      <span className={`block tracking-[-.02em] font-medium leading-tight ${open ? 'text-[21px]' : 'text-[17px]'}`}>{e.name}</span>
      <span className="sub block mt-1">{open ? (last ? `Letztes Training ${ago(last)}${maxes.max && e.kind === 'weight' ? `, Rekord ${kg(maxes.max)}` : ''}` : 'Zum ersten Mal in deinem Trainingsbuch') : all ? `${plural(nDone, 'Satz', 'Sätze')} erledigt` : `${nDone} von ${plural(e.sets.length, 'Satz', 'Sätzen')}${g ? `, zuletzt ${fmtSet(ghostSet(g, 'A', 0) ?? g.ex.sets.filter(x => x.done)[0], e.kind)}` : ''}`}</span></button>
      {open ? <IconBtn label={`Optionen für ${e.name}`} className="mt-2 mr-1.5" onClick={() => set({ t: 'menu', sx: e.id })}><Ellipsis size={20} strokeWidth={1.6} /></IconBtn> : all ? <span className="tick on !w-7 !h-7 !m-0 !mt-[18px] !mr-4"><Check size={15} strokeWidth={2.4} /></span> : <ChevronDown size={18} className="opacity-40 mt-[23px] mr-[18px]" />}</div>
    <div className={`expand ${open ? 'open' : ''}`}><div inert={!open}>
      {(setup || ex?.notes || e.note) && <button className="block w-full text-left px-[18px] pb-3 -mt-1 text-[13.5px] text-[var(--sand-ink)] whitespace-pre-line" onClick={() => set({ t: 'menu', sx: e.id })}>{[setup, ex?.notes, e.note].filter(Boolean).join('\n')}</button>}
      {showProg && <div className="mx-3 mb-3 rounded-2xl bg-white/[.05] pl-4 pr-1.5 py-1.5 flex items-center gap-2"><div className="flex-1 min-w-0"><div>Vorschlag <span className="mono text-[17px]">{kg(prog.weight)}</span></div><div className="text-[12.5px] text-[var(--ink-3)] truncate">Zuletzt {prog.last.replace(/\./g, ',')}</div></div><button className="chip on press" onClick={() => active.ex(e.id, y => y.sets.forEach(x => { if (x.type === 'A' && !x.done) { x.weight = prog.weight; x.suggested = true; x.auto = false } }))}>Übernehmen</button><IconBtn label="Vorschlag ausblenden" className="!w-9" onClick={() => setNo(true)}><X size={16} /></IconBtn></div>}
      {!!e.sets.length && <div className="sets text-center text-[12.5px] text-[var(--ink-3)] pb-1 px-1.5"><span>Satz</span><span>{e.ghostId && last ? dateFull(last).slice(0, 6) : 'Letztes Mal'}</span><span>{noWeight ? '' : e.kind === 'assist' ? `−${unitLabel()}` : e.kind === 'bwplus' ? `+${unitLabel()}` : unitLabel()}</span><span>{isTime ? 'Zeit' : isDist ? 'm' : 'WH'}</span><span /></div>}
      <div className="rows">{e.sets.map((x, i) => <SetRow key={x.id} e={e} x={x} label={labels[i]} prev={ghostSet(g, x.type, typeIndex(e.sets, i))} pct={showPct && x.weight != null ? pctFrom(ref!, x.weight) : null} noWeight={noWeight} field={field} finish={() => (x.done ? active.set(e.id, x.id, y => { y.done = false; y.doneAt = null }) : finish(x.id))} openType={() => set({ t: 'type', sx: e.id, set: x.id })} />)}</div>
      <div className="flex items-center gap-1.5 px-3 py-3"><button className="chip press flex-1 justify-center !min-h-[44px] text-[var(--ink)]" onClick={addSet}><Plus size={16} />Satz</button>{e.kind === 'weight' && <IconBtn label="Prozentrechner" className="bg-white/[.07]" onClick={() => set({ t: 'pct', sx: e.id })}><Percent size={17} strokeWidth={1.7} /></IconBtn>}{usesBar(e.equipment) && <IconBtn label="Scheibenrechner" className="bg-white/[.07]" onClick={() => set({ t: 'plates', sx: e.id, set: (e.sets.find(x => !x.done) ?? e.sets[e.sets.length - 1])?.id ?? '' })}><Disc3 size={18} strokeWidth={1.6} /></IconBtn>}{g && e.sets.some(x => !x.done) && <IconBtn label="Werte vom letzten Mal vorschlagen" className="bg-white/[.07]" onClick={() => { active.update(y => { y.exercises = y.exercises.map(z => (z.id === e.id ? fillFromGhost(z, g) : z)) }); toast('Werte als Vorschlag eingetragen') }}><History size={17} strokeWidth={1.7} /></IconBtn>}</div>
    </div></div>
  </Card>
}
function SetRow({ e, x, label, prev, pct, noWeight, field, finish, openType }: { e: SessionExercise; x: WSet; label: string; prev?: WSet; pct: number | null; noWeight: boolean; field: (id: string, f: 'weight' | 'reps' | 'time' | 'dist') => void; finish: () => void; openType: () => void }) {
  const p = useStore(pad); const second = e.kind === 'time' ? 'time' : e.kind === 'distance' ? 'dist' : 'reps'; const el = useRef<HTMLDivElement>(null); const on = p?.id.startsWith(x.id)
  useEffect(() => { if (!on) return; const t = setTimeout(() => { const b = el.current?.getBoundingClientRect(); const h = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--pad')) || 320; if (b && b.bottom > innerHeight - h - 78) scrollBy({ top: b.bottom - (innerHeight - h - 78), behavior: 'smooth' }) }, 60); return () => clearTimeout(t) }, [on])
  const dW = prev?.weight != null && x.weight != null && !noWeight ? r2(toDisp(x.weight) - toDisp(prev.weight)) : 0; const dR = prev?.reps != null && x.reps != null ? x.reps - prev.reps : 0
  const show = (x.done || !x.suggested) && (dW || dR); const good = e.kind === 'assist' ? dW < 0 : dW > 0
  const wv = x.weight ?? null; const sv = x[second] ?? null; const f2 = (v: number) => (second === 'time' ? clock(v) : num(v, 0))
  return <Swipe label="Entfernen" onDelete={() => { const at = e.sets.findIndex(y => y.id === x.id); active.ex(e.id, y => { y.sets = y.sets.filter(z => z.id !== x.id) }); toast(`Satz ${label} entfernt`, () => active.ex(e.id, y => { y.sets.splice(at, 0, x) })) }}>
    <div ref={el} className={`sets setrow px-1.5 ${x.done ? 'done' : ''}`} data-testid={`set-${label}`}>
      <button className={`h-[54px] mono text-[17px] t-${x.type}`} onClick={openType} aria-label={`Satz ${label}, ${SET_TYPES.find(t => t.id === x.type)!.label}. Typ ändern`}>{label}{x.note ? <span className="block text-[9px] leading-none opacity-70">Notiz</span> : null}</button>
      <span className="text-center leading-tight min-w-0"><span className="mono text-[14.5px] text-[var(--ink-2)] block truncate">{prev ? fmtSet(prev, e.kind) : x.repMax ? <span className="dim font-sans">{x.repMin && x.repMin !== x.repMax ? `${x.repMin}–${x.repMax}` : x.repMax} Wdh.</span> : '–'}</span>{show ? <span className="bump block text-[11.5px]" key={`${dW}${dR}`} style={{ color: (dW ? good : dR > 0) ? 'var(--accent)' : 'var(--ink-3)' }}>{dW ? `${signed(dW)} ${unitLabel()}` : `${signed(dR)} Wdh.`}</span> : null}</span>
      {noWeight ? <span /> : <button data-pad className={`cell ${p?.id === `${x.id}:weight` ? 'act' : ''} ${wv == null || (x.suggested && !x.done) ? 'ghost' : ''}`} aria-label={`Gewicht Satz ${label}`} onClick={() => field(x.id, 'weight')}><span key={wv} className="bump">{wv != null ? w(wv) : prev?.weight != null ? w(prev.weight) : '–'}</span>{pct != null ? <small>{num(pct, 0)} %</small> : x.type === 'W' && x.pct && wv == null ? <small>{num(x.pct, 0)} %</small> : x.type === 'W' && x.pct && !x.done ? <small>{num(x.pct, 0)} %</small> : null}</button>}
      <button data-pad className={`cell ${p?.id === `${x.id}:${second}` ? 'act' : ''} ${sv == null || (x.suggested && !x.done) ? 'ghost' : ''} ${noWeight ? 'col-start-4' : ''}`} aria-label={`${second === 'reps' ? 'Wiederholungen' : second === 'time' ? 'Zeit' : 'Distanz'} Satz ${label}`} onClick={() => field(x.id, second)}>{sv != null ? f2(sv) : prev?.[second] != null ? f2(prev[second]!) : '–'}</button>
      <button className="h-[54px]" aria-pressed={x.done} aria-label={x.done ? `Satz ${label} wieder öffnen` : `Satz ${label} abschließen`} onClick={finish}><span className={`tick ${x.done ? 'on' : ''}`}><Check size={18} strokeWidth={2.2} style={{ opacity: x.done ? 1 : setReady(x, e.kind) || prev ? 0.75 : 0.25 }} /></span></button>
    </div></Swipe>
}
function SetSheet({ s, e, id, onClose, openPlates }: { s: Session; e: SessionExercise; id: string; onClose: () => void; openPlates: () => void }) {
  const d = useData(); const i = e.sets.findIndex(x => x.id === id); const x = e.sets[i]; if (!x) return null
  const move = (k: number) => active.ex(e.id, y => { const j = i + k; if (j < 0 || j >= y.sets.length) return; [y.sets[i], y.sets[j]] = [y.sets[j], y.sets[i]] }); const ex = d.exercises.get(e.exerciseId)
  const setType = (t: SetType) => { active.set(e.id, id, y => { y.type = t; if (t !== 'W') y.auto = false }); buzz(d.settings); onClose() }
  return <Sheet title={`Satz ${setLabels(e.sets)[i]}`} sub={e.name} onClose={onClose}>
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
    <Text area label="Notiz zur Übung heute" placeholder="Notiz für heute" value={e.note ?? ''} set={v => active.ex(e.id, y => { y.note = v })} />
    <div className="rows -mx-[18px] mt-2">
      {e.kind === 'weight' && <Row icon={<Percent size={18} strokeWidth={1.6} />} label="Maximalgewicht" sub={r.value ? REF_LABEL[r.source] : 'Noch nicht festgelegt'} value={<span className="mono">{kg(r.value)}</span>} onClick={() => open({ t: 'ref', sx: e.id })} />}
      {e.kind === 'weight' && ex && <Row icon={<Plus size={18} strokeWidth={1.6} />} label={hasW ? 'Aufwärmsätze entfernen' : 'Aufwärmsätze einfügen'} sub={hasW ? 'Erledigte bleiben erhalten' : ex.warmup?.steps.length ? ex.warmup.steps.map(x => `${x.pct} %`).join(', ') : '30 %, 60 %'} chevron={false} onClick={() => { if (hasW) active.ex(e.id, y => { y.sets = y.sets.filter(x => x.type !== 'W' || x.done) }); else { active.ex(e.id, y => { y.sets.unshift(...warmupsFor(ex, d)) }); if (!r.value) toast('Lege ein Maximalgewicht fest, dann werden die Gewichte berechnet') } onClose() }} />}
      <Row icon={<History size={18} strokeWidth={1.6} />} label="Vergleichstraining wählen" onClick={() => open({ t: 'ghost', sx: e.id })} />
      <Row icon={<Timer size={18} strokeWidth={1.6} />} label="Satzpause" value={clock(e.rest ?? ex?.rest ?? d.settings.rest.A)} onClick={() => open({ t: 'rest', sx: e.id })} />
      <Row icon={<Repeat2 size={18} strokeWidth={1.6} />} label="Übung tauschen" onClick={() => open({ t: 'swap', sx: e.id })} />
      {(e.superset || next) && <Row icon={e.superset ? <Unlink2 size={18} strokeWidth={1.6} /> : <Link2 size={18} strokeWidth={1.6} />} label={e.superset ? 'Aus Supersatz lösen' : `Supersatz mit ${next.name}`} chevron={false} onClick={link} />}
      <Row icon={<NotebookPen size={18} strokeWidth={1.6} />} label="Verlauf, Technik und Einstellungen" onClick={() => go(`/uebung/${e.exerciseId}`)} />
    </div>
    <div className="grid grid-cols-3 gap-2 mt-3 text-[13px]">{([['Hoch', ArrowUp, () => move(-1), i === 0], ['Runter', ArrowDown, () => move(1), !next], ['Entfernen', Trash2, () => { active.update(x => { x.exercises.splice(i, 1); x.exercises = tidySupersets(x.exercises); if (x.focus === e.id) x.focus = x.exercises[Math.min(i, x.exercises.length - 1)]?.id ?? null }); onClose(); toast(`${e.name} entfernt`, () => active.update(x => { x.exercises.splice(i, 0, e); x.focus = e.id })) }, false]] as const).map(([l, I, f, dis]) => <button key={l} disabled={dis} className="press rounded-2xl bg-white/[.07] h-[58px] grid place-items-center content-center gap-1" onClick={f}><I size={18} strokeWidth={1.6} />{l}</button>)}</div>
  </Sheet>
}
function GhostSheet({ s, e, onClose }: { s: Session; e: SessionExercise; onClose: () => void }) {
  const d = useData(); const l = ghosts(d.sessions, e.exerciseId, s.startedAt).slice(0, 40); const prs = useMemo(() => new Set(records(d.sessions).filter(r => r.exerciseId === e.exerciseId).map(r => r.sessionId)), [d.sessions, e.exerciseId])
  return <Sheet title="Vergleichstraining" sub={e.name} onClose={onClose}>{!l.length ? <p className="sub py-3">Sobald du {e.name} einmal trainiert hast, kannst du dich hier mit jeder früheren Einheit vergleichen.</p> : <div className="rows -mx-[18px]">{l.map((g, i) => <button key={g.session.id} className="row" onClick={() => { active.ex(e.id, y => { y.ghostId = i ? g.session.id : null }); onClose() }}><span className="flex-1 min-w-0"><span className="block">{dateFull(g.session.startedAt)}<span className="sub ml-2">{i === 0 ? 'letztes Training' : ago(g.session.startedAt)}{prs.has(g.session.id) ? ', Rekord' : ''}</span></span><SetLine sets={g.ex.sets.filter(x => x.done && isWork(x))} kind={e.kind} /></span>{(e.ghostId ? e.ghostId === g.session.id : i === 0) && <Check size={17} className="text-[var(--accent)]" />}</button>)}</div>}</Sheet>
}
