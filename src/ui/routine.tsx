import { useEffect, useMemo, useState } from 'react'
import { DndContext, closestCenter } from '@dnd-kit/core'
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ChevronDown, Copy, Ellipsis, GripVertical, Pause, Pencil, Play, Plus, SkipForward, Trash2, X } from 'lucide-react'
import type { MoveCat, OwnMove, RoutineStep, Session, Template } from '../lib/types'
import { CATS, MOVES, stepOf, type Move } from '../data/moves'
import { useData } from '../lib/data'
import { active } from '../lib/active'
import { db, patchSettings, remove } from '../lib/db'
import { expand, extras, flowLeft, howTo, routineSec, stepText } from '../lib/routine'
import { ms, plural, uid } from '../lib/format'
import { chime } from '../lib/effects'
import { search } from '../lib/search'
import { similarity } from '../lib/notation'
import { NewRow } from './picker'
import { Btn, Card, Chips, IconBtn, Label, NumRow, Row, Rows, SearchField, Seg, Sheet, Text, ToggleRow } from './kit'
import { useSort } from './sort'
import { go, toast, useNow } from './store'

export const ROLE: Record<NonNullable<Template['role']>, string> = { warm: 'Warm-up', cool: 'Cool-down', mob: 'Mobility' }
export const about = (sec: number) => `ca. ${Math.max(1, Math.round(sec / 60))} min`
export const newRoutine = (role: NonNullable<Template['role']>, order: number): Template => ({ id: uid(), name: '', color: '#8E8A5E', sport: 'other', desc: '', muscles: [], items: [], order, role, steps: [] })

/* ---------- Geführter Ablauf ---------- */
export function RoutineRun({ s, onEnd }: { s: Session; onEnd: () => void }) {
  const f = s.flow!; const d = useData(); const now = useNow(); const l = useMemo(() => expand(f.steps), [f.steps]); const it = l[f.i]; const [how, setHow] = useState(false)
  const st = it?.step; const k = st ? f.steps.indexOf(st) : 0; const left = flowLeft(f, now); const timed = !!it && !!f.total && (it.rest || st!.mode === 'time'); const over = timed && left <= 0; const next = l.slice(f.i + 1).find(x => !x.rest && (x.step !== st || x.side !== it?.side || x.round !== it?.round)); const swap = next && next.step === st && next.side
  useEffect(() => { setHow(false) }, [k])
  useEffect(() => { if (!it) onEnd() }, [!it]) // eslint-disable-line react-hooks/exhaustive-deps
  // Ende der Zeit: Signal und, wenn gewünscht, von selbst weiter. Pausen und Seitenwechsel laufen immer durch.
  useEffect(() => {
    if (!over || f.fired || s.pausedAt) return; const late = f.endsAt ? Date.now() - f.endsAt > 6000 : false
    active.update(x => { if (x.flow) x.flow.fired = true }); if (!late) { if (d.settings.flowSound) chime(); if (d.settings.haptics) navigator.vibrate?.([60, 50, 60]) }
    if (!late && (d.settings.flowAuto || it!.rest || swap)) { const t = setTimeout(() => { const c = active.get()?.flow; if (c && c.i === f.i && c.fired) active.flowStep(1) }, 700); return () => clearTimeout(t) }
  }, [over, f.i]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!it || !st) return null
  const text = howTo(st); const ex = extras(st); const first = s.exercises[0]?.name
  return <div className="flow" data-testid="flow">
    <div className="flex items-baseline justify-between"><span className="text-[15px] text-[var(--ink-2)]">{ROLE[f.role]}</span><span className="mono text-[15px]"><span className="text-[var(--ink)]">{String(k + 1).padStart(2, '0')}</span><span className="text-[var(--ink-2)]"> / {String(f.steps.length).padStart(2, '0')}</span></span></div>
    <div className="flex gap-[3px] mt-3" aria-hidden>{f.steps.map((x, i) => <span key={x.id} className="h-[3px] flex-1 rounded-full" style={{ background: i < k ? 'var(--accent)' : i === k ? 'var(--ink)' : 'rgba(233,232,225,.18)' }} />)}</div>
    <div className="flex-1 flex flex-col justify-center items-center text-center py-5" key={f.i} style={{ animation: 'page .28s var(--ease)' }}>
      <h1 className="text-[clamp(28px,8.6vw,40px)] leading-[1.06] font-medium tracking-[-.04em] [hyphens:auto]" lang="de">{it.rest ? 'Kurze Pause' : st.name}</h1>
      {(it.side || (st.rounds > 1 && !it.rest)) && <p className="mt-2.5 text-[17px] text-[var(--sand-ink)]">{[it.side ? `Seite ${it.side}` : null, st.rounds > 1 ? `Durchgang ${it.round} von ${st.rounds}` : null].filter(Boolean).join(', ')}</p>}
      {timed ? <div className="mono text-[clamp(76px,25vw,112px)] leading-none font-medium mt-8 tracking-[-.07em]" role="timer" aria-label="Verbleibende Zeit">{ms(Math.ceil(left))}</div>
        : <div className="mt-8"><div className="text-[clamp(76px,25vw,112px)] leading-none font-medium tracking-[-.07em]">{st.mode === 'dist' ? (st.dist ?? 0) >= 1000 ? (st.dist! / 1000).toLocaleString('de-DE') : st.dist : st.reps}</div><div className="text-[17px] text-[var(--ink-2)] mt-3">{st.mode === 'dist' ? ((st.dist ?? 0) >= 1000 ? 'Kilometer' : 'Meter') : st.reps === 1 ? 'Wiederholung' : 'Wiederholungen'}{st.side ? ' je Seite' : ''}</div></div>}
      {!it.rest && (ex || st.note) && <p className="sub mt-5 max-w-[30ch]">{[ex, st.note].filter(Boolean).join('. ')}</p>}
      {!it.rest && text && <div className="mt-4 w-full max-w-[36ch]"><button className="link inline-flex items-center gap-1.5" aria-expanded={how} onClick={() => setHow(!how)}>So geht’s<ChevronDown size={15} style={{ transform: how ? 'rotate(180deg)' : undefined, transition: 'transform .2s' }} /></button><div className={`expand ${how ? 'open' : ''}`}><div inert={!how}><p className="text-[15px] leading-relaxed text-[var(--ink-2)] pt-1">{text}</p></div></div></div>}
    </div>
    <div className="text-center min-h-[46px]"><div className="sub">{next ? 'Als Nächstes' : 'Danach'}</div><div className="mt-0.5">{next ? swap ? `Seite ${next.side}` : next.step === st ? `Durchgang ${next.round}` : `${next.step.name}, ${stepText(next.step)}` : f.role === 'warm' && first ? first : 'Fertig'}</div></div>
    <div className="grid grid-cols-[1fr_auto_1fr] gap-2.5 mt-5 items-center">
      <button className="btn glass press !rounded-full !min-h-[60px] !px-3" disabled={f.i === 0} onClick={() => active.flowStep(-1)}>Zurück</button>
      {timed ? <button className="press w-[60px] h-[60px] rounded-full grid place-items-center bg-white/[.1]" aria-label={s.pausedAt ? 'Fortsetzen' : 'Pausieren'} onClick={() => (s.pausedAt ? active.resume() : active.pause())}>{s.pausedAt ? <Play size={20} fill="currentColor" strokeWidth={0} className="ml-0.5" /> : <Pause size={20} fill="currentColor" strokeWidth={0} />}</button> : <span className="w-0" />}
      <Btn className="!min-h-[60px] !px-3" onClick={() => active.flowStep(1)}>{next || it.rest ? 'Weiter' : 'Fertig'}</Btn></div>
    <div className="flex justify-between mt-2"><button className="link px-2" onClick={() => active.flowStep(1, true)}><span className="inline-flex items-center gap-1.5"><SkipForward size={15} strokeWidth={1.7} />Übung überspringen</span></button><button className="link px-2" onClick={() => { active.flowEnd(); onEnd() }}>{ROLE[f.role]} {f.role === 'warm' ? 'überspringen' : 'beenden'}</button></div>
  </div>
}

/* ---------- Übung wählen ---------- */
const own = (m: OwnMove): Move => ({ ...m, area: '', own: true })
const saveMoves = (l: OwnMove[]) => patchSettings({ moves: l })
type Draft = Omit<OwnMove, 'id' | 'at' | 'gone'>
/** Eigene Aufwärmübung anlegen oder bearbeiten. Liegt über der Auswahl, das Programm darunter bleibt, wie es ist. */
function MoveForm({ m, name, cat, onDone, onClose }: { m?: OwnMove; name: string; cat: MoveCat | null; onDone: (m: OwnMove) => void; onClose: () => void }) {
  const d = useData(); const [o, setO] = useState<Draft>(() => m ?? { name: name.trim(), cat: cat ?? 'Mobilisation', mode: 'reps', amount: 10, side: false, rounds: 1, rest: null, how: '', note: '' }); const set = (p: Partial<Draft>) => setO(x => ({ ...x, ...p }))
  const save = async () => { if (!o.name.trim()) return toast('Gib der Übung einen Namen'); const n: OwnMove = { ...o, id: m?.id ?? uid(), name: o.name.trim(), how: o.how.trim(), note: o.note?.trim(), amount: Math.max(1, o.amount), at: Date.now() }; await saveMoves([...d.settings.moves.filter(x => x.id !== n.id), n]); onDone(n) }
  return <Sheet over tall title={m ? 'Übung bearbeiten' : 'Eigene Übung'} onClose={onClose} footer={<Btn className="w-full" onClick={save}>{m ? 'Speichern' : 'Anlegen und hinzufügen'}</Btn>}>
    <Text label="Name der Übung" placeholder="Name der Übung" value={o.name} set={name => set({ name })} /><Label>Kategorie</Label><Chips wrap label="Kategorie der eigenen Übung" value={o.cat} set={cat => set({ cat })} options={CATS} />
    <div className="mt-4"><Seg label="Vorgabe" value={o.mode === 'time' ? 'time' : 'reps'} set={mode => set({ mode, amount: mode === 'time' ? 30 : 10 })} options={[['reps', 'Wiederholungen'], ['time', 'Dauer']]} /></div>
    <Rows className="mt-3">{o.mode === 'time' ? <NumRow label="Dauer" mode="clock" step={5} value={o.amount} set={v => set({ amount: v ?? 0 })} /> : <NumRow label="Wiederholungen" mode="int" value={o.amount} set={v => set({ amount: v ?? 0 })} />}<NumRow label="Durchgänge" mode="int" value={o.rounds ?? 1} set={v => set({ rounds: Math.min(20, Math.max(1, v ?? 1)) })} /><NumRow label="Pause danach" mode="clock" step={5} value={o.rest} set={v => set({ rest: v || null })} placeholder="keine" /><ToggleRow label="Pro Seite" sub="Links und rechts" on={!!o.side} set={side => set({ side })} /></Rows>
    <div className="grid gap-2 mt-3"><Text area label="Beschreibung" placeholder="Beschreibung, wenn du magst" value={o.how} set={how => set({ how })} /><Text label="Notiz" placeholder="Notiz, wenn du magst" value={o.note ?? ''} set={note => set({ note })} /></div>{m && <p className="sub mt-3 px-1">Programme, in denen die Übung schon steht, behalten ihre Werte.</p>}</Sheet>
}
export function MovePicker({ onPick, start }: { onPick: (s: RoutineStep, ready?: boolean) => void; start?: MoveCat }) {
  const d = useData(); const [q, setQ] = useState(''); const [c, setC] = useState<MoveCat | 'Eigene' | null>(start ?? null); const [form, setForm] = useState<{ m?: OwnMove } | null>(null); const [menu, setMenu] = useState<OwnMove | null>(null)
  const mine = d.settings.moves.filter(m => !m.gone); const words = !!q.trim()
  const l = search([...mine.map(own), ...MOVES].filter(m => !c || (c === 'Eigene' ? m.own : m.cat === c)), q, m => m.name, m => `${m.area} ${m.gear ?? ''} ${m.cat}${m.own ? ' eigene' : ''}`, similarity).sort((a, b) => b.s - a.s).map(r => r.x)
  // Auch Übungen aus der Kraftbibliothek lassen sich ins Aufwärmen mischen
  const lib = q.trim().length > 1 && !c ? search(d.exList.filter(e => !e.archived), q, e => e.de, e => e.en).sort((a, b) => b.s - a.s).map(r => r.x).slice(0, 12) : []
  const del = (m: OwnMove) => { const old = d.settings.moves; setMenu(null); void saveMoves(old.map(x => (x.id === m.id ? { ...x, gone: true, at: Date.now() } : x))); toast('Eigene Übung gelöscht', () => saveMoves(old.map(x => (x.id === m.id ? { ...x, at: Date.now() } : x)))) }
  const copy = (m: OwnMove) => { const n = { ...m, id: uid(), name: `${m.name} Kopie`, at: Date.now() }; setMenu(null); void saveMoves([...d.settings.moves, n]).then(() => setForm({ m: n })) }
  return <div><SearchField label="Aufwärmübung suchen" placeholder="Übung suchen" value={q} set={setQ} />
    <div className="mt-2.5"><Chips label="Kategorie" value={c} set={v => setC(c === v ? null : v)} options={mine.length ? ['Eigene', ...CATS] : CATS} /></div>
    {!l.length && !lib.length && <p className="mt-5 px-1 text-[var(--ink-2)]">Keine passende Übung gefunden.</p>}
    <div className="rows -mx-[18px] mt-2">{!words && <NewRow onClick={() => setForm({})} />}{l.map(m => <div key={m.id} className="flex items-center"><button className="row flex-1 min-w-0 !pr-2" onClick={() => onPick(stepOf(m, uid()))}><span className="min-w-0"><span className="block truncate">{m.name}</span><span className="sub block truncate">{(m.own ? ['Eigene Übung', m.cat] : [m.area, m.gear]).filter(Boolean).join(', ')}</span></span></button>{m.own ? <IconBtn label={`${m.name} verwalten`} onClick={() => setMenu(mine.find(x => x.id === m.id)!)}><Ellipsis size={18} strokeWidth={1.6} className="opacity-60" /></IconBtn> : <span className="sub pr-[18px] shrink-0">{stepText(stepOf(m, ''))}</span>}</div>)}
      {lib.map(e => <button key={e.id} className="row" onClick={() => onPick({ ...stepOf({ id: e.id, name: e.de, cat: 'Aktivierung', mode: e.kind === 'time' ? 'time' : 'reps', amount: e.kind === 'time' ? 30 : 12, side: e.unilateral, area: '', how: e.desc, own: true }, uid()), gear: e.equipment === 'Körpergewicht' ? null : e.equipment })}><span className="min-w-0"><span className="block truncate">{e.de}</span><span className="sub block truncate">{e.primary}, {e.equipment}</span></span></button>)}
      {words && <NewRow q={q} onClick={() => setForm({})} />}</div>
    {menu && <Sheet over title={menu.name} sub={menu.cat} onClose={() => setMenu(null)}><div className="rows -mx-[18px]"><Row icon={<Pencil size={18} strokeWidth={1.6} />} label="Bearbeiten" onClick={() => { setForm({ m: menu }); setMenu(null) }} /><Row icon={<Copy size={18} strokeWidth={1.6} />} label="Duplizieren" onClick={() => copy(menu)} /><Row danger icon={<Trash2 size={18} strokeWidth={1.6} />} label="Löschen" onClick={() => del(menu)} /></div></Sheet>}
    {form && <MoveForm m={form.m} name={q} cat={c === 'Eigene' ? null : c} onClose={() => setForm(null)} onDone={n => { const neu = !form.m; setForm(null); setQ(''); if (neu) { onPick(stepOf(own(n), uid()), true); toast(`${n.name} angelegt und hinzugefügt`) } else toast('Gespeichert') }} />}</div>
}

/* ---------- Übung einstellen ---------- */
function StepSheet({ s, set, del, onClose }: { s: RoutineStep; set: (p: Partial<RoutineStep>) => void; del: () => void; onClose: () => void }) {
  const cardio = s.cat === 'Cardio'; const [more, setMore] = useState(!!(s.rounds > 1 || s.rest || s.speed || s.level || s.intensity || s.note)); const how = howTo(s)
  const opts: ['time' | 'reps' | 'dist', string][] = cardio ? [['time', 'Dauer'], ['dist', 'Distanz']] : [['reps', 'Wiederholungen'], ['time', 'Dauer']]
  return <Sheet title={s.name} sub={s.cat} onClose={onClose} footer={<Btn className="w-full" onClick={onClose}>Fertig</Btn>}>
    <Seg label="Vorgabe" value={s.mode} set={mode => set({ mode, sec: mode === 'time' ? s.sec ?? (cardio ? 300 : 30) : s.sec, reps: mode === 'reps' ? s.reps ?? 10 : s.reps, dist: mode === 'dist' ? s.dist ?? 1000 : s.dist })} options={opts} />
    <div className="rows -mx-[18px] mt-3">{s.mode === 'time' ? <NumRow label="Dauer" mode="clock" step={cardio ? 60 : 5} value={s.sec} set={v => set({ sec: v ?? 0 })} /> : s.mode === 'reps' ? <NumRow label="Wiederholungen" mode="int" value={s.reps} set={v => set({ reps: v ?? 0 })} /> : <NumRow label="Distanz" unit="m" mode="int" step={100} value={s.dist} set={v => set({ dist: v ?? 0 })} />}
      {!cardio && <ToggleRow label="Pro Seite" sub={s.mode === 'time' ? 'Wechselt mit Hinweis von selbst die Seite' : undefined} on={s.side} set={side => set({ side })} />}</div>
    {!more ? <button className="link w-full text-center" onClick={() => setMore(true)}>Mehr einstellen</button> : <div className="rows -mx-[18px] border-t border-[var(--line)]"><NumRow label="Durchgänge" mode="int" value={s.rounds} set={v => set({ rounds: Math.min(20, Math.max(1, v ?? 1)) })} /><NumRow label="Pause danach" mode="clock" step={5} value={s.rest} set={rest => set({ rest: rest || null })} placeholder="keine" />
      {cardio && <><NumRow label="Geschwindigkeit" unit="km/h" step={0.5} value={s.speed} set={speed => set({ speed })} /><NumRow label="Widerstand" value={s.level} set={level => set({ level })} /><div className="px-[17px] py-3"><div className="mb-2">Intensität</div><Chips wrap label="Intensität" value={s.intensity ?? null} set={v => set({ intensity: s.intensity === v ? null : v })} options={['Sehr locker', 'Locker', 'Mittel', 'Zügig']} /></div></>}
      <div className="px-[17px] py-3 grid gap-2"><Text label="Equipment" placeholder="Equipment, zum Beispiel Miniband" value={s.gear ?? ''} set={gear => set({ gear: gear || null })} /><Text label="Notiz" placeholder="Persönliche Notiz" value={s.note ?? ''} set={note => set({ note })} /></div></div>}
    {how && <p className="sub mt-3 leading-relaxed">{how}</p>}<button className="link w-full text-center mt-2" style={{ color: 'var(--rust-ink)' }} onClick={() => { onClose(); del() }}>Aus der Routine entfernen</button></Sheet>
}
function Item({ s, open, first }: { s: RoutineStep; open: () => void; first: boolean }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: s.id })
  return <div ref={setNodeRef} className="flex items-center" style={{ transform: CSS.Translate.toString(transform), transition, position: 'relative', zIndex: isDragging ? 5 : undefined, background: isDragging ? 'rgba(58,63,54,.98)' : undefined, borderTop: first ? undefined : '1px solid var(--line)' }}><button className="w-11 h-[58px] grid place-items-center touch-none opacity-45 cursor-grab" aria-label={`${s.name} verschieben`} {...attributes} {...listeners}><GripVertical size={18} /></button><button className="flex-1 min-w-0 text-left py-2.5 pr-[17px] flex items-center gap-3" onClick={open}><span className="flex-1 min-w-0"><span className="block truncate">{s.name}</span>{extras(s) && <span className="sub block truncate">{extras(s)}</span>}</span><span className="mono text-[14.5px] text-[var(--ink-2)] shrink-0">{stepText(s)}</span></button></div>
}
/** Liste mit Ziehen, Hinzufügen und Einstellen. Ohne vorgeschriebene Phasen, alles darf gemischt werden. */
export function StepList({ steps, set }: { steps: RoutineStep[]; set: (s: RoutineStep[]) => void }) {
  const sens = useSort(); const [ed, setEd] = useState<string | null>(null); const [pick, setPick] = useState(false); const cur = steps.find(s => s.id === ed)
  return <>{!!steps.length && <Card><DndContext sensors={sens} collisionDetection={closestCenter} onDragEnd={({ active: a, over }) => over && a.id !== over.id && set(arrayMove(steps, steps.findIndex(s => s.id === a.id), steps.findIndex(s => s.id === over.id)))}><SortableContext items={steps.map(s => s.id)} strategy={verticalListSortingStrategy}>{steps.map((s, i) => <Item key={s.id} s={s} first={!i} open={() => setEd(s.id)} />)}</SortableContext></DndContext></Card>}
    <button className="btn btn-soft w-full mt-2.5 press" onClick={() => setPick(true)}><Plus size={18} strokeWidth={1.7} />Übung hinzufügen</button>
    {cur && <StepSheet s={cur} set={p => set(steps.map(s => (s.id === cur.id ? { ...s, ...p } : s)))} del={() => { const old = steps; set(steps.filter(s => s.id !== cur.id)); toast(`${cur.name} entfernt`, () => set(old)) }} onClose={() => setEd(null)} />}
    {pick && <Sheet tall title="Übung hinzufügen" onClose={() => setPick(false)}><MovePicker onPick={(s, ready) => { set([...steps, s]); setPick(false); if (!ready) setEd(s.id) }} /></Sheet>}</>
}
/** Zuweisen, neu anlegen oder entfernen */
export function RoutineSheet({ role, value, onPick, onClose, forId }: { role: 'warm' | 'cool'; value?: string | null; onPick: (id: string | null) => void; onClose: () => void; forId?: string }) {
  const d = useData(); const l = d.routines.filter(r => !r.archived && (r.role === role || (role === 'cool' && r.role === 'mob')))
  return <Sheet title={role === 'warm' ? 'Warm-up wählen' : 'Cool-down wählen'} onClose={onClose}><div className="rows -mx-[18px]">{l.map(r => <button key={r.id} className="row" aria-pressed={value === r.id} onClick={() => { onPick(r.id); onClose() }}><span className="flex-1 min-w-0"><span className="block truncate">{r.name}</span><span className="sub block truncate">{[r.desc, plural(r.steps?.length ?? 0, 'Übung', 'Übungen')].filter(Boolean).join(', ')}</span></span><span className="sub shrink-0">{about(routineSec(r))}</span>{value === r.id && <span className="w-2 h-2 rounded-full bg-[var(--accent)]" />}</button>)}
    <Row icon={<Plus size={18} strokeWidth={1.6} />} label="Neue Routine erstellen" onClick={() => { onClose(); go(`/routine/neu?art=${role}${forId ? `&fuer=${forId}` : ''}`) }} />{value && <Row danger icon={<X size={18} strokeWidth={1.6} />} label={`${ROLE[role]} entfernen`} onClick={() => { onPick(null); onClose() }} />}</div></Sheet>
}
export async function deleteRoutine(r: Template, all: Template[]) {
  const used = all.filter(t => t.warmId === r.id || t.coolId === r.id); const undo = await remove('templates', r.id); for (const t of used) await db.templates.update(t.id, { ...(t.warmId === r.id ? { warmId: null } : {}), ...(t.coolId === r.id ? { coolId: null } : {}) })
  return async () => { await undo(); for (const t of used) await db.templates.update(t.id, { warmId: t.warmId, coolId: t.coolId }) }
}
