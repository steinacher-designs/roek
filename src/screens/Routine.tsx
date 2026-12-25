import { useEffect, useState } from 'react'
import { Copy, Ellipsis, Play, Trash2 } from 'lucide-react'
import type { Template } from '../lib/types'
import { useData } from '../lib/data'
import { db } from '../lib/db'
import { routineSec } from '../lib/routine'
import { plural, uid } from '../lib/format'
import { Btn, Chips, Empty, Header, Label, Page, Row, Seg, Section, Sheet, Text } from '../ui/kit'
import { back, confirmDelete, go, route, toast } from '../ui/store'
import { about, deleteRoutine, newRoutine, StepList } from '../ui/routine'
import { startSession } from '../ui/parts'

export default function Routine({ id }: { id: string }) {
  const d = useData(); const src = d.routines.find(r => r.id === id); const [r, setR] = useState<Template | null>(null); const [m, setM] = useState(false); const q = new URLSearchParams(route.get().split('?')[1]); const [fuer] = useState(q.get('fuer')); const [plan] = useState(q.get('plan'))
  useEffect(() => { if (r) return; if (src) setR(structuredClone(src)); else if (id === 'neu') setR(newRoutine((q.get('art') as 'warm') || 'warm', Math.max(100, ...d.routines.map(x => x.order)) + 1)) }, [src, id, r]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!r) return <Page><Header title="Routine" /><Empty title="Diese Routine gibt es nicht mehr" /></Page>
  // Laufend gesichert, sobald ein Name da ist
  const up = (p: Partial<Template>) => { const n = { ...r, ...p }; setR(n); if (n.name.trim()) { void db.templates.put(n).then(() => (fuer && !src ? db.templates.update(fuer, n.role === 'cool' ? { coolId: n.id } : { warmId: n.id }) : undefined)) } }
  const key = r.role === 'cool' ? 'coolId' : 'warmId'; const tpl = d.templates.filter(t => t.sport === 'strength' && !t.archived)
  const done = () => { if (!r.name.trim()) return toast('Gib der Routine einen Namen'); back('/training') }
  return <Page docked><Header title={id === 'neu' ? 'Neue Routine' : ''} onBack={() => (r.steps?.length && !r.name.trim() ? toast('Gib der Routine einen Namen') : back('/training'))} right={<div className="flex gap-2 items-center">{src && <button className="pill press" aria-label="Weitere Aktionen" onClick={() => setM(true)}><Ellipsis size={19} strokeWidth={1.6} /></button>}<Btn sm onClick={done}>Fertig</Btn></div>} />
    <div className="grid gap-2"><Text label="Name der Routine" placeholder="Name, zum Beispiel Push Warm-up" value={r.name} set={name => up({ name })} /><Text label="Beschreibung" placeholder="Kurzbeschreibung" value={r.desc} set={desc => up({ desc })} /></div>
    <div className="mt-3"><Seg label="Art" value={r.role!} set={role => up({ role })} options={[['warm', 'Warm-up'], ['cool', 'Cool-down'], ['mob', 'Mobility']]} /></div>
    <Section title="Ablauf" action={<span className="sub">{r.steps?.length ? about(routineSec(r)) : ''}</span>}><StepList steps={r.steps ?? []} set={steps => up({ steps })} /></Section>
    {r.role !== 'mob' && !!tpl.length && r.name.trim() && <><Label>{r.role === 'cool' ? 'Nach diesen Trainings anbieten' : 'Vor diesen Trainings starten'}</Label><Chips wrap label="Zugewiesene Trainings" value={tpl.filter(t => t[key] === r.id).map(t => t.id)} set={tid => { const t = tpl.find(x => x.id === tid)!; const v = t[key] === r.id ? null : r.id; void db.templates.update(tid, key === 'coolId' ? { coolId: v } : { warmId: v }) }} options={tpl.map(t => [t.id, t.name] as [string, string])} /></>}
    {!!r.steps?.length && r.name.trim() && <div className="sticky z-20 mt-7 grid" style={{ bottom: 'calc(var(--dock) + 12px)' }}><Btn onClick={() => startSession(d, { template: r, planId: plan })}><Play size={15} fill="currentColor" strokeWidth={0} />Jetzt durchführen</Btn></div>}
    {m && <Sheet title={r.name} sub={plural(r.steps?.length ?? 0, 'Übung', 'Übungen')} onClose={() => setM(false)}><div className="rows -mx-[18px]"><Row icon={<Copy size={18} strokeWidth={1.6} />} label="Duplizieren" chevron={false} onClick={async () => { const n = { ...structuredClone(r), id: uid(), name: `${r.name} Kopie`, order: r.order + 0.5 }; await db.templates.add(n); setM(false); go(`/routine/${n.id}`, true); toast('Routine dupliziert') }} /><Row danger icon={<Trash2 size={18} strokeWidth={1.6} />} label="Löschen" onClick={async () => { setM(false); if (!(await confirmDelete(`${r.name} löschen?`, 'Zugewiesene Trainings starten danach ohne diese Routine.'))) return; const undo = await deleteRoutine(r, d.templates); back('/training'); toast('Routine gelöscht', undo) }} /></div></Sheet>}
  </Page>
}
