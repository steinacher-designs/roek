import { useMemo, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import type { Exercise, RefSource, WarmupConfig, WSet } from '../lib/types'
import { db } from '../lib/db'
import { useData } from '../lib/data'
import { active, refFor, stepFor, useActive, usesBar, warmSets } from '../lib/active'
import { pctFrom, pctOf, platesFor, r2, REF_LABEL, roundTo, setLabels } from '../lib/calc'
import { kg, num, uid, w, unitFor, clock, fromDisp, toDisp, type Unit } from '../lib/format'
import { barOf, platesAt } from '../lib/smart'
import { Btn, Chips, IconBtn, Label, Num, NumRow, Row, Seg, Sheet, Text, ToggleRow } from './kit'
import { go, toast } from './store'

/* ---------- Bezugsgewicht ---------- */
export async function setReference(ex: Exercise, patch: Partial<Exercise>, d: ReturnType<typeof useData>) {
  await db.exercises.update(ex.id, patch)
  const n = { ...ex, ...patch }; const r = refFor(n, d.sessions).value
  if (r) active.setRef(ex.id, r, d, n)
}
export function RefSheet({ ex, onClose, over }: { ex: Exercise; onClose: () => void; over?: boolean }) {
  const d = useData(); const cur = d.exercises.get(ex.id) ?? ex; const { maxes, source, value } = refFor(cur, d.sessions); const u = unitFor(ex.id)
  const [m, setM] = useState<number | null>(cur.refManual ?? null); const [p, setP] = useState<number | null>(cur.planned ?? null)
  const rows: [RefSource, number | null | undefined, string][] = [['manual', m, 'Von dir festgelegt, ändert sich nie von selbst'], ['rm1', maxes.rm1, 'Schwerste tatsächlich ausgeführte Einzelwiederholung'], ['e1rm', maxes.e1rm == null ? null : r2(maxes.e1rm), maxes.e1rmFrom ? `Schätzung nach Epley aus ${maxes.e1rmFrom}` : 'Schätzung nach Epley'], ['max', maxes.max, 'Schwerster Arbeitssatz bisher'], ['planned', p, 'Gewicht, das du als Nächstes anpeilst']]
  return <Sheet over={over} title="Maximalgewicht" sub={cur.de} onClose={onClose} footer={<Btn className="w-full" onClick={onClose}>Fertig</Btn>}>
    <div className="flex items-baseline gap-2 mt-1 mb-4"><span className="mono text-[40px] leading-none">{w(value, u)}</span><span className="text-[var(--ink-2)]">{u}</span><span className="sub ml-auto">{value ? REF_LABEL[source] : 'Noch kein Wert'}</span></div>
    <p className="sub mb-3">Wähle, welcher Wert als Grundlage für Prozentangaben und Aufwärmsätze dient.</p>
    <div className="rows -mx-[18px]">{rows.map(([id, v, sub]) => <div key={id} className="row"><button className="flex-1 text-left flex items-center gap-3 min-w-0" aria-pressed={source === id} disabled={v == null && id !== 'manual' && id !== 'planned'} onClick={() => setReference(cur, { refSource: id }, d)}><span className="w-5 h-5 rounded-full border-[1.5px] grid place-items-center shrink-0" style={{ borderColor: source === id ? 'var(--accent)' : 'rgba(233,232,225,.3)' }}>{source === id && <span className="w-2.5 h-2.5 rounded-full" style={{ background: 'var(--accent)' }} />}</span><span><span className="block">{REF_LABEL[id]}</span><span className="sub block">{sub}</span></span></button>{id === 'manual' ? <Num label="Eigenes Referenzgewicht" weight u={u} value={m} set={v2 => { setM(v2); void setReference(cur, { refManual: v2, refSource: 'manual' }, d) }} /> : id === 'planned' ? <Num label="Geplantes Arbeitsgewicht" weight u={u} value={p} set={v2 => { setP(v2); void setReference(cur, { planned: v2 }, d) }} /> : <span className="mono text-[17px] text-[var(--ink-2)]">{id === 'e1rm' && v != null ? '≈ ' : ''}{w(v, u)}</span>}</div>)}</div>
  </Sheet>
}

/* ---------- Prozentrechner ---------- */
const QUICK = [10, 20, 30, 40, 50, 60, 70, 75, 80, 85, 90, 95, 100]
export function PercentSheet({ exerciseId, sxId, onClose }: { exerciseId?: string | null; sxId?: string | null; onClose: () => void }) {
  const d = useData(); const u = unitFor(exerciseId); const s = useActive(); const sx = s?.exercises.find(e => e.id === sxId); const ex = exerciseId ? d.exercises.get(exerciseId) : undefined
  const r = refFor(ex, d.sessions); const [free, setFree] = useState<number | null>(100); const ref = ex ? r.value : free; const step = ex ? stepFor(ex, d) : d.settings.steps.barbell
  const [mode, setMode] = useState<'to' | 'from'>('to'); const [pct, setPct] = useState<number | null>(60); const [weight, setWeight] = useState<number | null>(80)
  const [multi, setMulti] = useState<number[] | null>(null); const [pick, setPick] = useState(false); const [refs, setRefs] = useState(false); const [name, setName] = useState('')
  const saved = useLiveQuery(() => db.percents.toArray(), []) ?? []
  const exact = ref && pct != null ? pctOf(ref, pct) : null; const real = exact == null ? null : roundTo(exact, step, d.settings.rounding)
  const make = (type: WSet['type'], p: number): WSet => ({ id: uid(), type, done: false, reps: null, pct: p, ref, auto: false, suggested: true, weight: roundTo(pctOf(ref!, p), step, d.settings.rounding) })
  const add = (type: WSet['type'], list: number[]) => {
    active.ex(sx!.id, e => { const n = list.map(p => make(type, p)); if (type === 'W') { const i = e.sets.findIndex(x => x.type !== 'W'); e.sets.splice(i < 0 ? e.sets.length : i, 0, ...n) } else e.sets.push(...n) })
    toast(list.length > 1 ? `${list.length} Aufwärmsätze hinzugefügt` : type === 'W' ? 'Als Aufwärmsatz übernommen' : 'Als Arbeitssatz übernommen'); onClose()
  }
  const labels = sx ? setLabels(sx.sets) : []
  return <Sheet title="Prozentrechner" sub={ex?.de ?? 'Ohne Übung'} onClose={onClose}>
    <Seg label="Rechenrichtung" value={mode} set={setMode} options={[['to', 'Prozent in Gewicht'], ['from', 'Gewicht in Prozent']]} />
    <div className="rows -mx-[18px] mt-3">
      {ex ? <Row label="Referenzgewicht" sub={r.value ? REF_LABEL[r.source] : 'Antippen und festlegen'} value={<span className="mono text-[17px] text-[var(--ink)]">{kg(r.value, u)}</span>} chevron onClick={() => setRefs(true)} /> : <NumRow label="Referenzgewicht" weight value={free} set={setFree} />}
      {mode === 'to' ? <NumRow label="Prozent" unit="%" step={5} value={pct} set={setPct} /> : <NumRow label="Gewicht" weight u={u} value={weight} set={setWeight} />}
    </div>
    {mode === 'from' ? <div className="py-6"><div className="mono text-[46px] leading-none">{ref && weight != null ? num(pctFrom(ref, weight), 1) : '–'}<span className="text-[22px] ml-1">%</span></div><p className="sub mt-2">des Referenzgewichts{ref ? ` von ${kg(ref, u)}` : ''}</p></div> : ex && !ref ? <div className="py-5"><p className="text-[var(--ink-2)]">Für die Berechnung fehlt noch das Maximalgewicht dieser Übung. Trage einen eigenen Wert ein oder nimm einen aus deiner Historie.</p><Btn className="w-full mt-4" onClick={() => setRefs(true)}>Maximalgewicht festlegen</Btn></div> : multi ? <>
      <Label>Prozentstufen wählen</Label><Chips wrap value={multi.map(String)} set={v => setMulti(multi.includes(+v) ? multi.filter(x => x !== +v) : [...multi, +v].sort((a, b) => a - b))} options={[...new Set([...QUICK, ...multi])].sort((a, b) => a - b).map(q => [String(q), `${num(q)} %`] as [string, string])} />
      {!!saved.length && <><Label>Gespeicherte Stufen</Label><Chips wrap value={null} set={id => setMulti(saved.find(x => x.id === id)!.pcts)} options={saved.map(x => [x.id, x.name] as [string, string])} /></>}
      {!!multi.length && ref && <div className="mt-4 grid grid-cols-3 gap-y-2.5">{multi.map(p => <div key={p}><span className="sub">{num(p)} %</span><div className="mono text-[18px]">{w(roundTo(pctOf(ref, p), step, d.settings.rounding), u)}</div></div>)}</div>}
      <div className="grid gap-2 mt-5">{sx && <Btn disabled={!multi.length || !ref} onClick={() => add('W', multi)}>{multi.length || ''} Aufwärmsätze erstellen</Btn>}<div className="flex gap-2"><Text label="Name der Prozentvorlage" placeholder="Name der Vorlage" value={name} set={setName} /><Btn kind="soft" sm className="!min-h-[48px]" disabled={!multi.length || !name.trim()} onClick={async () => { await db.percents.add({ id: uid(), name: name.trim(), pcts: multi }); setName(''); toast('Prozentvorlage gespeichert') }}>Sichern</Btn></div><button className="link justify-self-center" onClick={() => setMulti(null)}>Einzelne Stufe berechnen</button></div>
    </> : <>
      <div className="mt-3"><Chips value={pct == null ? null : String(pct)} set={v => setPct(+v)} options={QUICK.map(q => [String(q), `${q} %`] as [string, string])} label="Schnellauswahl" /></div>
      <div className="flex items-end justify-between py-6"><div><div className="sub mb-1">Einstellbar in {kg(step, u)}-Schritten</div><div className="mono text-[46px] leading-none" key={real}><span className="bump" data-testid="pct-real">{w(real, u)}</span><span className="font-sans text-[17px] text-[var(--ink-2)] ml-2">{u}</span></div></div><div className="text-right"><div className="sub mb-1">Exakt</div><div className="mono text-[20px]" data-testid="pct-exact">{w(exact, u)}</div></div></div>
      {sx && ref ? pick ? <><Label>In welchen Satz eintragen?</Label><Chips wrap value={null} set={id => { active.set(sx.id, id, x => { x.weight = real; x.pct = pct; x.ref = ref; x.auto = false; x.suggested = !x.done }); toast('Gewicht eingetragen'); onClose() }} options={sx.sets.map((x, i) => [x.id, labels[i]] as [string, string])} /></> : <div className="grid grid-cols-2 gap-2"><Btn onClick={() => add('W', [pct!])} disabled={real == null}>Aufwärmsatz</Btn><Btn kind="soft" onClick={() => add('A', [pct!])} disabled={real == null}>Arbeitssatz</Btn><Btn kind="soft" className="col-span-2" onClick={() => setPick(true)} disabled={real == null || !sx.sets.length}>In vorhandenen Satz eintragen</Btn></div> : null}
      <button className="link w-full text-center mt-2" onClick={() => setMulti(pct ? [30, 60] : [])}>Mehrere Stufen auf einmal</button>
    </>}
    {refs && ex && <RefSheet over ex={ex} onClose={() => setRefs(false)} />}
  </Sheet>
}

/* ---------- Scheibenrechner ---------- */
const PC: Record<string, [number, number, string]> = { 25: [86, 13, '#8a5444'], 20: [86, 11, '#5e717a'], 15: [76, 10, '#a3936a'], 10: [64, 9, '#6f7a5c'], 5: [48, 8, '#b9b7aa'], 2.5: [38, 6, '#7d7f76'], 1.25: [30, 5, '#96978c'], 0.5: [24, 4, '#a9a99e'] }
const PL: Record<string, [number, number, string]> = { 45: PC[20], 35: PC[15], 25: PC[10], 10: PC[5], 5: PC[2.5], 2.5: PC[1.25] }
export function BarDrawing({ perSide, u = 'kg' }: { perSide: { kg: number; n: number }[]; u?: Unit }) {
  const list = perSide.flatMap(p => Array.from({ length: p.n }, () => p.kg)); let x = 0
  const items = list.map(k => { const [h, t, c] = PC[k] ?? (u === 'lb' ? PL[Math.round(toDisp(k, 'lb') * 10) / 10] : undefined) ?? [44, 7, '#888']; const o = { k, h, t, c, x }; x += t + 2.5; return o })
  // Beschriftung mit Mindestabstand, schmale Scheiben liegen dichter als ihre Zahlen
  let tx = -Infinity
  const labels = perSide.map(p => { const g = items.filter(i => i.k === p.kg); const cx = 242 + (g[0].x + g[g.length - 1].x + g[0].t) / 2; tx = Math.max(cx, tx + 24); return { k: p.kg, h: g[0].h, cx, tx } })
  const side = (dir: 1 | -1) => items.map((p, i) => { const px = 170 + dir * (72 + p.x) - (dir < 0 ? p.t : 0); return <g key={i}><rect x={px} y={55 - p.h / 2} width={p.t} height={p.h} rx="2" fill={p.c} /><rect x={px + .5} y={55 - p.h / 2 + .5} width={p.t - 1} height={p.h - 1} rx="1.6" fill="none" stroke="rgba(0,0,0,.28)" /></g> })
  return <svg viewBox="0 0 340 126" className="w-full" role="img" aria-label={list.length ? `Pro Seite: ${perSide.map(p => `${p.n} mal ${w(p.kg, u)} ${u === 'lb' ? 'Pfund' : 'Kilogramm'}`).join(', ')}` : 'Leere Stange'}>
    <rect x="98" y="53" width="144" height="4" fill="#8d9088" /><rect x="6" y="51" width="92" height="8" rx="2" fill="#6d7069" /><rect x="242" y="51" width="92" height="8" rx="2" fill="#6d7069" /><rect x="95" y="46" width="4" height="18" rx="1" fill="#a2a59b" /><rect x="241" y="46" width="4" height="18" rx="1" fill="#a2a59b" />{side(1)}{side(-1)}
    {labels.map(l => <g key={l.k}><path d={`M${l.cx} ${55 + l.h / 2 + 3}V98L${l.tx} 105`} fill="none" stroke="rgba(233,232,225,.25)" strokeWidth=".7" /><text x={l.tx} y="115" textAnchor="middle" fontSize="8.5" fill="rgba(233,232,225,.72)" fontFamily="IBM Plex Mono">{w(l.k, u)}</text></g>)}
  </svg>
}
export function PlateSheet({ weight, exercise, sxId, setId, onClose }: { weight?: number | null; exercise?: Exercise; sxId?: string | null; setId?: string | null; onClose: () => void }) {
  const d = useData(); const loc = d.location; const [t, setT] = useState<number | null>(weight ?? 80)
  const u = unitFor(exercise?.id); const [bar, setBar] = useState(exercise ? barOf(exercise, d) : loc?.bar ?? 20); const plates = useMemo(() => platesAt(exercise?.id, loc?.plates.length ? loc.plates : d.locations.find(l => l.plates.length)?.plates ?? []), [exercise?.id, u, loc, d.locations])
  const r = useMemo(() => (t == null ? null : platesFor(t, bar, plates)), [t, bar, plates])
  const saveBar = (b: number) => { setBar(b); if (exercise) void db.exercises.update(exercise.id, { bar: b }) }
  return <Sheet title="Scheibenrechner" sub={exercise?.de ?? loc?.name} onClose={onClose}>
    <div className="rows -mx-[18px]"><NumRow label="Zielgewicht" sub="Gesamtgewicht inkl. Stange" weight u={u} value={t} set={setT} step={2.5} /><NumRow label="Gewicht der Stange" weight u={u} value={bar} set={v => v != null && saveBar(v)} /></div>
    <div className="mt-3"><Chips value={w(bar, u)} set={v => saveBar(fromDisp(+v.replace(',', '.'), u))} options={(u === 'lb' ? ['45', '35', '25'] : ['20', '15', '10']).map(x => [x, `${x} ${u}`] as [string, string])} label="Langhantel" /></div>
    {r && <><div className="mt-4 -mx-2"><BarDrawing perSide={r.perSide} u={u} /></div>
      {r.underBar ? <p className="mt-2 text-[var(--sand-ink)]">Das Ziel liegt unter dem Gewicht der Stange. Nimm die leere Stange mit {kg(bar, u)}, eine leichtere Stange oder Kurzhanteln.</p> : <>
        {!r.exact && <p className="mb-3 text-[var(--sand-ink)]">{kg(t, u)} sind mit deinen Scheiben nicht einstellbar. Angezeigt wird {kg(r.total, u)}.</p>}
        <div className="flex justify-between items-baseline"><span className="sub">Pro Seite</span><span className="sub">Gesamt <span className="mono text-[var(--ink)] text-[17px] ml-1">{w(r.total, u)}</span></span></div>
        <div className="flex flex-wrap gap-x-6 gap-y-1 mt-1.5" data-testid="plates">{r.perSide.length ? r.perSide.map(p => <span key={p.kg} className="mono text-[19px]">{p.n} × {w(p.kg, u)}</span>) : <span>Keine Scheiben, nur die Stange</span>}</div></>}
      {!r.exact && (r.below != null || r.above != null) && <><Label>Nächste mögliche Gewichte</Label><div className="flex gap-2">{[r.below, r.above].filter((x): x is number => x != null).map(x => <button key={x} className="chip press" onClick={() => setT(x)}>{kg(x, u)}</button>)}</div></>}</>}
    <div className="grid gap-2 mt-6">{sxId && setId && r && !r.underBar && <Btn onClick={() => { active.set(sxId, setId, x => { x.weight = r.total; x.auto = false; x.suggested = !x.done }); toast('Gewicht eingetragen'); onClose() }}>{kg(r.total, u)} in Satz eintragen</Btn>}<button className="link" onClick={() => { onClose(); go(`/einstellungen/orte`) }}>Scheibenbestand bearbeiten</button></div>
  </Sheet>
}

/* ---------- Aufwärmsätze konfigurieren ---------- */
export function WarmupEditor({ ex }: { ex: Exercise }) {
  const d = useData(); const r = refFor(ex, d.sessions); const step = stepFor(ex, d); const u = unitFor(ex.id); const [refs, setRefs] = useState(false); const [name, setName] = useState<string | null>(null)
  const cfg: WarmupConfig = ex.warmup ?? { enabled: false, round: true, auto: true, steps: d.warmups.find(x => x.id === 'wu-standard')?.steps ?? [] }
  const save = (p: Partial<WarmupConfig>) => void db.exercises.update(ex.id, { warmup: { ...cfg, ...p } })
  const st = (i: number, p: Partial<WarmupConfig['steps'][0]>) => save({ steps: cfg.steps.map((x, k) => (k === i ? { ...x, ...p } : x)) })
  const bar = usesBar(ex.equipment) ? barOf(ex, d) : 0
  return <div>
    <div className="rows -mx-[18px]"><ToggleRow label="Aufwärmsätze automatisch anlegen" sub="Vor den Arbeitssätzen, beim Start des Trainings" on={cfg.enabled} set={v => save({ enabled: v })} /></div>
    <div className={`expand ${cfg.enabled ? 'open' : ''}`}><div inert={!cfg.enabled}>
      <div className="mt-3"><Chips value={null} set={id => save({ steps: structuredClone(d.warmups.find(x => x.id === id)!.steps) })} options={d.warmups.map(x => [x.id, x.name] as [string, string])} label="Aufwärmvorlage" /></div>
      <div className="rows -mx-[18px] mt-3"><Row label="Bezugsgewicht" sub={r.value ? REF_LABEL[r.source] : 'Noch keines festgelegt'} value={<span className="mono text-[17px] text-[var(--ink)]">{kg(r.value, u)}</span>} chevron onClick={() => setRefs(true)} /></div>
      <div className="grid grid-cols-[30px_1fr_1fr_1fr_64px_36px] gap-1.5 items-center text-center mt-3 -mx-1">
        <span /><span className="sub">Prozent</span><span className="sub">Wdh.</span><span className="sub">Pause</span><span className="sub">Gewicht</span><span />
        {cfg.steps.map((s, i) => { const ww = r.value ? (cfg.round ? roundTo(pctOf(r.value, s.pct), step, d.settings.rounding) : pctOf(r.value, s.pct)) : null; return <div key={i} className="contents"><span className="t-W mono">W{i + 1}</span><Num className="!min-w-0 !px-2 !text-center" label={`Prozent, Aufwärmsatz ${i + 1}`} step={5} value={s.pct} set={v => st(i, { pct: v ?? 0 })} /><Num className="!min-w-0 !px-2 !text-center" label={`Wiederholungen, Aufwärmsatz ${i + 1}`} mode="int" value={s.reps} set={v => st(i, { reps: v ?? 0 })} /><Num className="!min-w-0 !px-2 !text-center" label={`Pause, Aufwärmsatz ${i + 1}`} mode="clock" step={15} value={s.rest} set={v => st(i, { rest: v ?? 0 })} /><span className="mono text-[16px]" style={{ color: ww != null && bar && ww < bar - 0.01 ? 'var(--rust-ink)' : undefined }}>{w(ww, u)}</span><IconBtn label={`Aufwärmsatz ${i + 1} entfernen`} className="!w-9" onClick={() => save({ steps: cfg.steps.filter((_, k) => k !== i) })}><Trash2 size={16} strokeWidth={1.5} className="opacity-60" /></IconBtn></div> })}
      </div>
      {!!bar && r.value && cfg.steps.some(s => roundTo(pctOf(r.value!, s.pct), step, d.settings.rounding) < bar - 0.01) && <p className="text-[13px] mt-2 text-[var(--rust-ink)]">Rot markierte Gewichte liegen unter der leeren Stange ({kg(bar, u)}).</p>}
      <button className="btn btn-soft btn-sm press w-full mt-3" onClick={() => { const l = cfg.steps[cfg.steps.length - 1]; save({ steps: [...cfg.steps, { pct: Math.min(95, (l?.pct ?? 20) + 15), reps: Math.max(1, (l?.reps ?? 12) - 3), rest: l?.rest ?? 60 }] }) }}><Plus size={16} />Stufe hinzufügen</button>
      <div className="rows -mx-[18px] mt-3"><ToggleRow label="Auf einstellbares Gewicht runden" sub={`In Schritten von ${kg(step, u)}`} on={cfg.round} set={v => save({ round: v })} /><ToggleRow label="An neues Bezugsgewicht anpassen" sub="Betrifft nur offene, unveränderte Aufwärmsätze" on={cfg.auto} set={v => save({ auto: v })} /></div>
      {name == null ? <button className="link w-full text-center" onClick={() => setName('')}>Als Aufwärmvorlage speichern</button> : <div className="flex gap-2 mt-2"><Text label="Name der Aufwärmvorlage" placeholder="Name der Vorlage" value={name} set={setName} /><Btn kind="soft" className="!min-h-[48px]" disabled={!name.trim()} onClick={async () => { await db.warmups.add({ id: uid(), name: name.trim(), steps: cfg.steps }); setName(null); toast('Aufwärmvorlage gespeichert') }}>Sichern</Btn></div>}
    </div></div>
    {refs && <RefSheet over ex={ex} onClose={() => setRefs(false)} />}
  </div>
}
export function warmupsFor(ex: Exercise, d: ReturnType<typeof useData>) { const cfg = ex.warmup ?? { enabled: true, round: true, auto: true, steps: d.warmups.find(x => x.id === 'wu-standard')?.steps ?? [] }; return warmSets(ex, d, cfg) }
export const fmtSet = (s: Pick<WSet, 'weight' | 'reps' | 'time' | 'dist'>, kind: string, u?: Unit) => (kind === 'time' ? (s.time ? clock(s.time) : '–') : kind === 'distance' ? (s.dist ? `${num(s.dist)} m${s.weight ? ` × ${w(s.weight, u)}` : ''}` : '–') : kind === 'bw' || ((kind === 'bwplus' || kind === 'assist') && !s.weight) ? `${s.reps ?? '–'} Wdh.` : kind === 'bwplus' ? `+${w(s.weight, u)} × ${s.reps ?? '–'}` : kind === 'assist' ? `−${w(s.weight, u)} × ${s.reps ?? '–'}` : `${w(s.weight, u)} × ${s.reps ?? '–'}`)

/** Sätze in einer Zeile, klar voneinander getrennt */
export const SetLine = ({ sets, kind, u }: { sets: WSet[]; kind: string; u?: Unit }) => <span className="mono text-[13.5px] text-[var(--ink-2)] flex flex-wrap gap-x-3.5">{sets.map(x => <span key={x.id}>{fmtSet(x, kind, u)}</span>)}</span>
