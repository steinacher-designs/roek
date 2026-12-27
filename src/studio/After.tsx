import './studio.css'
import { useState } from 'react'
import { Btn } from '../ui/kit'
import { go } from '../ui/store'
import { progressOf, socialOn, useStudio } from './store'
import { CoverArt } from './ui'
import { runArt } from './Home'

/** Unter der Trainingszusammenfassung: Stand des Programms */
export default function After({ tpl }: { tpl: string }) {
  const s = useStudio(); const r = s.runs.filter(x => Object.values(x.tpl).includes(tpl)).sort((a, b) => b.at - a.at)[0]; const [off, setOff] = useState(false); if (!r) return null; const p = progressOf(r, s.d); const over = p.done >= p.total
  return <div className="mt-7 flex gap-4 items-center"><button className="press shrink-0" aria-label={r.name} onClick={() => go(`/studio/p/${r.ref}`)}><CoverArt a={runArt(r, s)} className="w-[84px]" now /></button><div className="flex-1 min-w-0"><p className="text-[17px] font-medium tracking-[-.02em]">{over ? `${r.name} abgeschlossen` : `Einheit ${p.done} von ${p.total}`}</p><p className="sub mt-0.5">{over ? `${r.doc.weeks} Wochen, ${p.total} Einheiten` : p.next ? `Als Nächstes: ${p.next.day.name}` : ''}</p>{socialOn(s.d.settings) && !r.rated && !off && (over || p.done === r.doc.days.length) && <Btn sm kind="soft" className="mt-2.5" onClick={() => { setOff(true); go(`/studio/p/${r.ref}`) }}>Programm bewerten</Btn>}</div></div>
}
