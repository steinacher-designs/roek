import { useMemo, useState } from 'react'
import { Heart, Plus } from 'lucide-react'
import type { Exercise } from '../lib/types'
import { EQUIPMENT, MUSCLES } from '../data/exercises'
import { useData } from '../lib/data'
import { db } from '../lib/db'
import { similarity } from '../lib/notation'
import { search } from '../lib/search'
import { Chips, IconBtn, SearchField, Sheet } from './kit'
import { NewExercise } from './exform'

export function useExerciseFilter(init = '') {
  const d = useData(); const [q, setQ] = useState(init); const [m, setM] = useState<string | null>(null); const [e, setE] = useState<string | null>(null); const [fav, setFav] = useState(false); const [here, setHere] = useState(false)
  const list = useMemo(() => {
    const l = d.exList.filter(x => !x.archived && (!m || x.primary === m || x.secondary.includes(m)) && (!e || x.equipment === e) && (!fav || x.fav) && (!here || !d.location || d.location.equipment.includes(x.equipment)))
    return search(l, q, x => x.de, x => `${x.en} ${x.primary} ${x.equipment}${x.custom ? ' eigene' : ''}`, similarity)
      .sort((a, b) => b.s - a.s || Number(!!m && b.x.primary === m) - Number(!!m && a.x.primary === m) || a.x.de.localeCompare(b.x.de, 'de')).map(r => r.x)
  }, [d.exList, d.location, q, m, e, fav, here])
  const bar = <><SearchField label="Übung suchen" value={q} set={setQ} />
    <div className="grid gap-1.5 mt-2.5"><div className="scroller"><button className="chip press shrink-0" aria-pressed={fav} onClick={() => setFav(!fav)}><Heart size={14} />Favoriten</button>{d.location && <button className="chip press shrink-0" aria-pressed={here} onClick={() => setHere(!here)}>{d.location.name}</button>}{MUSCLES.map(x => <button key={x} className="chip press shrink-0" aria-pressed={m === x} onClick={() => setM(m === x ? null : x)}>{x}</button>)}</div><Chips label="Equipment" value={e} set={v => setE(e === v ? null : v)} options={EQUIPMENT} /></div></>
  return { list, bar, q }
}
export function ExerciseRow({ x, onClick, right }: { x: Exercise; onClick: () => void; right?: React.ReactNode }) {
  return <div className="flex items-center"><button className="row flex-1 min-w-0 !pr-1" onClick={onClick}><span className="min-w-0"><span className="block truncate">{x.de}</span><span className="sub block truncate">{x.primary}, {x.equipment}{x.custom ? ', eigene Übung' : ''}</span></span></button>{right ?? <IconBtn label={x.fav ? `${x.de} aus Favoriten entfernen` : `${x.de} zu Favoriten`} onClick={() => db.exercises.update(x.id, { fav: !x.fav })}><Heart size={17} strokeWidth={1.6} fill={x.fav ? 'var(--accent)' : 'none'} className={x.fav ? 'text-[var(--accent)]' : 'opacity-40'} /></IconBtn>}</div>
}
export function Picker({ onPick }: { onPick: (e: Exercise) => void }) {
  const f = useExerciseFilter(); const [n, setN] = useState(40); const [neu, setNeu] = useState(false)
  return <div>{f.bar}{!f.list.length && <p className="mt-5 px-1 text-[var(--ink-2)]">Keine passende Übung gefunden.</p>}<div className="rows -mx-[18px] mt-2">{f.list.slice(0, n).map(x => <ExerciseRow key={x.id} x={x} onClick={() => onPick(x)} />)}<NewRow q={f.list.length ? '' : f.q} onClick={() => setNeu(true)} /></div>{f.list.length > n && <button className="link w-full text-center py-3" onClick={() => setN(n + 60)}>Weitere {f.list.length - n} anzeigen</button>}
    {neu && <Sheet over tall title="Eigene Übung" onClose={() => setNeu(false)}><NewExercise name={f.q} onDone={e => { setNeu(false); onPick(e) }} /></Sheet>}</div>
}
export const NewRow = ({ q, onClick }: { q?: string; onClick: () => void }) => <button className="row" onClick={onClick}><Plus size={18} className="opacity-70 shrink-0" /><span className="min-w-0 truncate">Eigene Übung erstellen{q?.trim() ? `: „${q.trim()}“` : ''}</span></button>
