import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { decide, may, NAME, type Cat } from '../lib/consent'
import { FACTS, HEALTH_YES, INFO } from '../data/consents'
import { forgetHealth, hasHealth } from '../lib/adaptday'
import { ask } from './store'

export const Facts = ({ c }: { c: Cat }) => <dl className="grid gap-3 text-[15px] leading-relaxed">{FACTS.map(([k, l]) => <div key={k}><dt className="sub">{l}</dt><dd>{INFO[c][k]}</dd></div>)}</dl>
/** Eine Funktion wurde ausdrücklich angetippt, aber die Einwilligung fehlt. Fragt genau dann und nie von selbst. */
export async function need(c: Cat): Promise<boolean> {
  if (may(c)) return true
  const r = await ask({ title: 'Dafür brauchst du eine Einwilligung', text: <><span className="block mb-3">{NAME[c]}. {c === 'health' ? HEALTH_YES : `${INFO[c].what} ${INFO[c].why}`}</span><span className="block">{INFO[c].where} Widerrufen kannst du jederzeit unter Profil, Datenschutz.</span></>, actions: [{ label: 'Einwilligen', value: 'y', kind: 'soft' }, { label: 'Nicht einwilligen', value: 'n', kind: 'soft' }] })
  if (r !== 'y') return false; await decide({ [c]: true }); return true
}
/** Nach einem Nein zu Gesundheitsdaten: vorhandene Werte behalten oder löschen */
export async function clearHealth(force = false): Promise<boolean> {
  if (!(await hasHealth())) return false
  const r = await ask({ title: 'Vorhandene Gesundheitswerte löschen?', text: 'Schlaf, HRV, Ruhepuls, Stress, Body Battery, Schritte, aktive Energie und deine Check-ins, mit Konto auch auf dem Server. Trainings und Körpergewicht bleiben.', actions: [{ label: 'Werte löschen', value: 'y', kind: 'rust' }, { label: force ? 'Abbrechen' : 'Behalten, aber nicht mehr verwenden', value: 'n', kind: 'soft' }] })
  if (r !== 'y') return false; await forgetHealth(); return true
}
/** Eine Kategorie mit Schalter und aufklappbarer Erklärung */
export function Choice({ c, on, set }: { c: Cat; on: boolean; set: (v: boolean) => void }) {
  const [open, setOpen] = useState(false)
  return <div className="px-[18px] py-1"><div className="flex items-center gap-3"><button className="flex-1 min-w-0 text-left py-3 press" aria-expanded={open} onClick={() => setOpen(!open)}><span className="block leading-snug">{NAME[c]}</span><span className="sub flex items-center gap-1 mt-0.5"><span>{INFO[c].short}</span><ChevronDown size={15} strokeWidth={1.7} className="shrink-0 transition-transform" style={{ transform: open ? 'rotate(180deg)' : undefined }} /></span></button><button role="switch" aria-checked={on} aria-label={NAME[c]} className="switch" onClick={() => set(!on)} /></div><div className={`expand ${open ? 'open' : ''}`} inert={!open}><div><div className="pb-4 pt-1"><Facts c={c} /></div></div></div></div>
}
