import { useMemo, useState } from 'react'
import { ChevronRight, Plus } from 'lucide-react'
import { dayKey } from '../lib/format'
import { go } from '../ui/store'
import { byTime, gr, kcal, mealNow, mealsOn } from './core'
import { eatenSum, goalFor, useDay, useFuel } from './store'
import { AddFlow, Bar, MACRO, Ring } from './ui'

/** Kompakte Karte auf Home, Platz frei wählbar */
export default function FuelCard() {
  const { d, cfg } = useFuel(); const day = dayKey(); const { log, ready } = useDay(day); const [add, setAdd] = useState(false); const goal = useMemo(() => goalFor(cfg, day, d), [cfg, day, d]); const s = eatenSum(log); const next = byTime(mealsOn(cfg)).flatMap(m => log.filter(e => e.plan && e.meal === m.id).map(e => ({ m, e })))[0]
  if (!cfg.at || !Object.values(cfg.parts).some(Boolean)) return <button className="glass press mt-4 w-full text-left flex items-center gap-3 px-[18px] py-4" onClick={() => go('/fuel')}><span className="flex-1"><span className="block font-medium">FUEL einrichten</span><span className="sub">Wähle, was du nutzen möchtest</span></span><ChevronRight size={17} strokeWidth={1.6} className="opacity-50" /></button>
  if (!cfg.parts.diary) return <button className="glass press mt-4 w-full text-left flex items-center gap-3 px-[18px] py-4" onClick={() => go('/fuel')}><span className="flex-1 min-w-0"><span className="block font-medium truncate">{next ? next.e.name : cfg.parts.plan ? 'Essensplan' : cfg.parts.recipes ? 'Rezepte' : 'FUEL'}</span><span className="sub">{next ? `${next.m.name}, geplant` : cfg.parts.plan ? 'Für heute ist nichts geplant' : 'Kochbuch öffnen'}</span></span><ChevronRight size={17} strokeWidth={1.6} className="opacity-50" /></button>
  const left = goal.kcal == null ? null : goal.kcal - (s.n.kcal ?? 0)
  return <><div className="glass mt-4 overflow-hidden" data-testid="fuel-card"><div className="flex items-center pr-2"><button className="press flex-1 min-w-0 text-left flex items-center gap-4 pl-[18px] py-4" onClick={() => go('/fuel')} aria-label={`FUEL, ${kcal(s.n.kcal ?? 0)} kcal gegessen${left != null ? `, ${kcal(Math.abs(left))} ${left >= 0 ? 'übrig' : 'über dem Ziel'}` : ''}`}><Ring v={s.n.kcal ?? 0} goal={goal.kcal} size={62}><span className="text-[13px] font-medium tracking-[-.03em]">{goal.kcal ? `${Math.min(999, Math.round(((s.n.kcal ?? 0) / goal.kcal) * 100))} %` : ''}</span></Ring><span className="min-w-0"><span className="block text-[17px] font-medium tracking-[-.02em]">{kcal(s.n.kcal ?? 0)} kcal</span><span className="sub block mt-0.5">{left == null ? `${gr(s.n.p ?? 0)} g Protein` : left >= 0 ? `${kcal(left)} übrig` : `${kcal(-left)} über dem Ziel`}</span></span></button><button className="pill press !w-12 !h-12" aria-label="Essen eintragen" disabled={!ready} onClick={() => setAdd(true)}><Plus size={21} strokeWidth={1.6} /></button></div>
    <div className="grid grid-cols-3 gap-4 px-[18px] pb-4">{(['p', 'c', 'f'] as const).map(k => <Bar key={k} label={{ p: 'Protein', c: 'Kohlenh.', f: 'Fett' }[k]} v={s.n[k]} goal={goal[k]} color={MACRO[k]} />)}</div></div>{add && <AddFlow cfg={cfg} day={day} meal={mealNow(cfg)?.id ?? 'sn'} onClose={() => setAdd(false)} />}</>
}
