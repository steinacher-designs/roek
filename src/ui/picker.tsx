import { useMemo, useState } from 'react'
import { Heart, Plus, Search } from 'lucide-react'
import type { Exercise } from '../lib/types'
import { EQUIPMENT, MUSCLES } from '../data/exercises'
import { useData } from '../lib/data'
import { db } from '../lib/db'
import { similarity } from '../lib/notation'
import { Chips, IconBtn } from './kit'

export function useExerciseFilter(init = '') {
  const d = useData(); const [q, setQ] = useState(init); const [m, setM] = useState<string | null>(null); const [e, setE] = useState<string | null>(null); const [fav, setFav] = useState(false); const [here, setHere] = useState(false)
  const list = useMemo(() => {
    const t = q.trim().toLowerCase()
    return d.exList.filter(x => !x.archived && (!m || x.primary === m || x.secondary.includes(m)) && (!e || x.equipment === e) && (!fav || x.fav) && (!here || !d.location || d.location.equipment.includes(x.equipment)))
      .map(x => ({ x, s: !t ? 1 : x.de.toLowerCase().startsWith(t) ? 4 : `${x.de} ${x.en} ${x.primary}`.toLowerCase().includes(t) ? 3 : t.length > 3 ? similarity(t, x.de) : 0 })).filter(r => r.s >= 0.5)
      .sort((a, b) => b.s - a.s || Number(!!m && b.x.primary === m) - Number(!!m && a.x.primary === m) || a.x.de.localeCompare(b.x.de, 'de')).map(r => r.x)
  }, [d.exList, d.location, q, m, e, fav, here])
  const bar = <><label className="field flex items-center gap-2.5 !py-0"><Search size={18} strokeWidth={1.6} className="opacity-55 shrink-0" /><input aria-label="Übung suchen" type="search" className="bg-transparent outline-none w-full h-12 text-[16px]" placeholder="Übung suchen" value={q} onChange={x => setQ(x.target.value)} /></label>
    <div className="grid gap-1.5 mt-2.5"><div className="scroller"><button className="chip press shrink-0" aria-pressed={fav} onClick={() => setFav(!fav)}><Heart size={14} />Favoriten</button>{d.location && <button className="chip press shrink-0" aria-pressed={here} onClick={() => setHere(!here)}>{d.location.name}</button>}{MUSCLES.map(x => <button key={x} className="chip press shrink-0" aria-pressed={m === x} onClick={() => setM(m === x ? null : x)}>{x}</button>)}</div><Chips label="Equipment" value={e} set={v => setE(e === v ? null : v)} options={EQUIPMENT} /></div></>
  return { list, bar, q }
}
export function ExerciseRow({ x, onClick, right }: { x: Exercise; onClick: () => void; right?: React.ReactNode }) {
  return <div className="flex items-center"><button className="row flex-1 min-w-0 !pr-1" onClick={onClick}><span className="min-w-0"><span className="block truncate">{x.de}</span><span className="sub block truncate">{x.primary}, {x.equipment}{x.custom ? ', eigene Übung' : ''}</span></span></button>{right ?? <IconBtn label={x.fav ? `${x.de} aus Favoriten entfernen` : `${x.de} zu Favoriten`} onClick={() => db.exercises.update(x.id, { fav: !x.fav })}><Heart size={17} strokeWidth={1.6} fill={x.fav ? 'var(--accent)' : 'none'} className={x.fav ? 'text-[var(--accent)]' : 'opacity-40'} /></IconBtn>}</div>
}
export function Picker({ onPick, onNew }: { onPick: (e: Exercise) => void; onNew?: (name: string) => void }) {
  const f = useExerciseFilter(); const [n, setN] = useState(40)
  return <div>{f.bar}<div className="rows -mx-[18px] mt-2">{f.list.slice(0, n).map(x => <ExerciseRow key={x.id} x={x} onClick={() => onPick(x)} />)}{onNew && <button className="row" onClick={() => onNew(f.q)}><Plus size={18} className="opacity-70" />Eigene Übung{f.q.trim() ? ` „${f.q.trim()}“` : ''} anlegen</button>}</div>{f.list.length > n && <button className="link w-full text-center py-3" onClick={() => setN(n + 60)}>Weitere {f.list.length - n} anzeigen</button>}</div>
}
