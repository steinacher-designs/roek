import { useMemo, useRef, useState } from 'react'
import type { Settings } from '../lib/types'
import { useData } from '../lib/data'
import { db, patchSettings, persistStorage } from '../lib/db'
import { dayKey, DAYS2, addDays, weekStart, uid } from '../lib/format'
import { EQUIPMENT } from '../data/exercises'
import { fitTemplate, proposals } from '../lib/start'
import { Btn, Chips, Label, NumRow, Rows, Seg, Text, ToggleRow } from '../ui/kit'
import { Wordmark, Mark } from '../ui/brand'
import { track } from '../lib/usage'
import { missing } from '../lib/consent'
import { Dot } from '../ui/parts'
import Consent from './Consent'

export const GOALS = ['Hybrid', 'Muskelaufbau', 'Maximalkraft', 'Ausdauer', 'Körperfett reduzieren', 'Gesund bleiben']
export const LEVELS = ['Einsteiger', 'Fortgeschritten', 'Erfahren', 'Wettkampf']
export default function Onboarding() {
  const d = useData(); const s = d.settings; const [step, setStep] = useState(0); const [bw, setBw] = useState<number | null>(d.bodyWeight); const [plan, setPlan] = useState<string | null>(null); const [gate, setGate] = useState<'go' | 'skip' | null>(null); const busy = useRef(false); const up = (p: Partial<Settings>) => void patchSettings(p)
  const pre = useMemo(() => proposals(s), [s]); const cur = pre.find(x => x.id === plan) ?? pre[0]
  const done = async (skip = false) => {
    if (busy.current) return; busy.current = true
    if (bw) await db.body.put({ id: `weight:${dayKey()}`, key: 'weight', date: dayKey(), value: bw })
    const units = cur.days.filter(Boolean).length
    if (!skip) {
      const own = d.location?.equipment ?? s.equipment
      for (const t of d.templates) { const n = fitTemplate(t, d.exercises, own); if (n?.items.length) await db.templates.update(t.id, { items: n.items }) }
    }
    if (!skip && units) {
      const mon = weekStart(dayKey())
      for (const [i, id] of cur.days.entries()) { const t = d.templates.find(x => x.id === id); await db.recurring.add({ id: uid(), weekday: i, templateId: id, name: t?.name ?? 'Ruhetag', color: t?.color ?? '#484B47', sport: t?.sport ?? 'other', rest: !id, from: addDays(mon, i) < dayKey() ? dayKey() : addDays(mon, i), every: 1 }) }
      // Das Wochenziel entspricht dem, was der Plan tatsächlich vorsieht
      if (units < s.daysPerWeek) up({ daysPerWeek: units })
    }
    void persistStorage(); await patchSettings({ onboarded: true }); track('onboarding')
  }
  const steps = [
    <div key="0" className="min-h-[74dvh] flex flex-col justify-between"><Wordmark height={22} /><div><Mark size={92} className="mb-9 -ml-1 opacity-90" /><h1 className="text-[46px] leading-[1.02] font-medium tracking-[-.048em]">Dein Trainings&shy;buch für Kraft und Ausdauer.</h1><p className="text-[17px] text-[var(--ink-2)] mt-5 max-w-[32ch]">Ohne Konto nutzbar. Auch offline. Abgleich zwischen Geräten nur, wenn du dich anmeldest.</p></div></div>,
    <div key="1"><h1 className="h1">Zu dir</h1><p className="text-[var(--ink-2)] mt-2">Alle Angaben sind freiwillig.</p><Label>Vorname</Label><Text label="Vorname" autoComplete="given-name" placeholder="Vorname" value={s.name} set={name => up({ name })} /><div className="mt-4"><Rows><NumRow label="Körpergewicht" weight step={0.5} value={bw} set={setBw} /><NumRow label="Körpergröße" unit="cm" mode="int" value={s.height} set={height => up({ height })} /></Rows></div><Label>Trainingsziel</Label><Chips wrap label="Trainingsziel" value={s.goal} set={goal => up({ goal: s.goal === goal ? '' : goal })} options={GOALS} /><Label>Erfahrung</Label><Chips wrap label="Erfahrung" value={s.experience} set={experience => up({ experience: s.experience === experience ? '' : experience })} options={LEVELS} /></div>,
    <div key="2"><h1 className="h1">Deine Woche</h1><div className="mt-5"><Rows><ToggleRow label="Krafttraining" on={s.sports.strength} set={v => up({ sports: { ...s.sports, strength: v } })} /><ToggleRow label="Laufen" on={s.sports.run} set={v => up({ sports: { ...s.sports, run: v } })} /><ToggleRow label="Radfahren" on={s.sports.ride} set={v => up({ sports: { ...s.sports, ride: v } })} /><NumRow label="Einheiten pro Woche" mode="int" value={s.daysPerWeek} set={v => up({ daysPerWeek: Math.min(21, Math.max(1, v ?? 1)) })} /></Rows></div><Label>Bevorzugte Trainingstage (freiwillig)</Label><div className="grid grid-cols-7 gap-1.5">{DAYS2.map((x, i) => <button key={x} className="chip justify-center press !px-0 !min-h-[46px]" aria-pressed={s.prefDays.includes(i)} onClick={() => up({ prefDays: s.prefDays.includes(i) ? s.prefDays.filter(y => y !== i) : [...s.prefDays, i].sort() })}>{x}</button>)}</div></div>,
    <div key="3"><h1 className="h1">Im Studio</h1><div className="mt-5"><Rows><NumRow label="Arbeitssätze je Übung" mode="int" value={s.defaultSets} set={v => up({ defaultSets: Math.min(10, Math.max(1, v ?? 3)) })} /><NumRow label="Satzpause" mode="clock" step={15} value={s.rest.A} set={v => up({ rest: { ...s.rest, A: v ?? 120 } })} /><NumRow label="Gewichtsschritt Langhantel" weight step={0.5} value={d.location?.steps.barbell ?? s.steps.barbell} set={v => { const b = v || 2.5; up({ steps: { ...s.steps, barbell: b } }); if (d.location) void db.locations.update(d.location.id, { steps: { ...d.location.steps, barbell: b } }) }} /></Rows></div><Label>Gewichtseinheit</Label><Seg label="Gewichtseinheit" value={s.unit} set={unit => up({ unit })} options={[['kg', 'Kilogramm'], ['lb', 'Pfund']]} /><Label>Verfügbare Geräte (Fehlendes abwählen)</Label><Chips wrap label="Verfügbare Geräte" value={s.equipment} set={e => { const n = s.equipment.includes(e) ? s.equipment.filter(x => x !== e) : [...s.equipment, e]; up({ equipment: n }); if (d.location) void db.locations.update(d.location.id, { equipment: n }) }} options={EQUIPMENT as unknown as string[]} /></div>,
    <div key="4"><h1 className="h1">Womit startest du?</h1><p className="text-[var(--ink-2)] mt-2">Dein Wochenplan lässt sich jederzeit anpassen.</p><div className="grid gap-2.5 mt-6">{pre.map(p => <button key={p.id} className="glass press text-left px-5 py-4" aria-pressed={cur.id === p.id} style={cur.id === p.id ? { background: 'rgba(120,127,108,.34)', borderColor: 'rgba(233,232,225,.3)' } : undefined} onClick={() => setPlan(p.id)}><span className="h3 block">{p.name}</span><span className="sub block mt-0.5">{p.sub}</span>{!!p.days.length && <span className="flex gap-1.5 mt-3">{p.days.map((x, i) => <Dot key={i} size={11} c={d.templates.find(t => t.id === x)?.color ?? 'rgba(233,232,225,.16)'} />)}</span>}</button>)}</div></div>,
  ]
  // Zuerst die Entscheidung über die Daten, dann alle Angaben
  const first = (to: 'go' | 'skip') => { if (missing().length) setGate(to); else if (to === 'skip') void done(true); else { setStep(1); scrollTo(0, 0) } }
  if (gate) return <Consent onBack={() => { setGate(null); scrollTo(0, 0) }} onDone={() => { const to = gate; if (to === 'skip') void done(true); else { setGate(null); setStep(1); scrollTo(0, 0) } }} />
  return <main className="page !pb-32" style={{ paddingTop: 'calc(var(--safe-t) + 26px)' }}><div key={step} style={{ animation: 'page .25s' }}>{steps[step]}</div>
    <div className="fixed inset-x-0 bottom-0 z-30 px-4 pt-4" style={{ paddingBottom: 'calc(var(--safe-b) + 16px)', background: 'linear-gradient(transparent, rgba(14,16,13,.82) 38%)' }}><div className="max-w-[528px] mx-auto flex gap-2">{step > 0 ? <Btn kind="soft" onClick={() => { setStep(step - 1); scrollTo(0, 0) }}>Zurück</Btn> : <Btn kind="soft" onClick={() => first('skip')}>Überspringen</Btn>}<Btn className="flex-1" onClick={() => { if (step === 0) first('go'); else if (step < steps.length - 1) { setStep(step + 1); scrollTo(0, 0) } else void done() }}>{step === 0 ? 'Einrichten' : step === steps.length - 1 ? 'Loslegen' : 'Weiter'}</Btn></div></div></main>
}
