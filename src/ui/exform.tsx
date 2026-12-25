import { useState } from 'react'
import { Plus } from 'lucide-react'
import type { Exercise, Kind } from '../lib/types'
import { EQUIPMENT, KINDS, MUSCLES } from '../data/exercises'
import { db } from '../lib/db'
import { uid } from '../lib/format'
import { Btn, Chips, Label, PickRow, Rows, Text, ToggleRow } from './kit'
import { toast } from './store'

export type F = Pick<Exercise, 'de' | 'en' | 'primary' | 'secondary' | 'equipment' | 'kind' | 'unilateral' | 'desc'>
export function Fields({ e, set }: { e: F; set: (p: Partial<F>) => void }) {
  return <><div className="grid gap-2"><Text label="Deutscher Name" placeholder="Deutscher Name" value={e.de} set={de => set({ de })} /><Text label="Englischer Name" placeholder="Englischer Name" value={e.en} set={en => set({ en })} /></div><Label>Hauptmuskel</Label><Chips wrap label="Hauptmuskel" value={e.primary} set={primary => set({ primary, secondary: e.secondary.filter(x => x !== primary) })} options={MUSCLES as unknown as string[]} /><Label>Hilfsmuskeln</Label><Chips wrap label="Hilfsmuskeln" value={e.secondary} set={m => set({ secondary: e.secondary.includes(m) ? e.secondary.filter(x => x !== m) : [...e.secondary, m] })} options={MUSCLES.filter(x => x !== e.primary) as unknown as string[]} /><Label>Equipment</Label><Chips wrap label="Equipment" value={e.equipment} set={equipment => set({ equipment })} options={EQUIPMENT as unknown as string[]} /><div className="mt-4"><Rows><PickRow label="Übungstyp" value={e.kind} set={(kind: Kind) => set({ kind })} options={KINDS.map(k => [k.id, k.label])} /><ToggleRow label="Einseitige Übung" sub="Wiederholungen gelten je Seite" on={e.unilateral} set={unilateral => set({ unilateral })} /></Rows></div><Label>Ausführung</Label><Text area label="Ausführung" placeholder="Kurze Beschreibung der Technik" value={e.desc} set={desc => set({ desc })} /></>
}
/** Neue Übung anlegen und sofort weiterverwenden, ohne die aktuelle Ansicht zu verlassen */
export function NewExercise({ name = '', onDone }: { name?: string; onDone: (e: Exercise) => void }) {
  const [e, setE] = useState<F>({ de: name.trim(), en: '', primary: 'Brust', secondary: [], equipment: 'Maschine', kind: 'weight', unilateral: false, desc: '' })
  const save = async () => { if (!e.de.trim()) return toast('Gib der Übung einen Namen'); const n: Exercise = { ...e, de: e.de.trim(), id: uid(), custom: true }; await db.exercises.add(n); toast('Übung angelegt'); onDone(n) }
  return <><Fields e={e} set={p => setE({ ...e, ...p })} /><Btn className="w-full mt-6" onClick={save}><Plus size={18} />Übung anlegen</Btn></>
}
