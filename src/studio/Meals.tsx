import { useMemo } from 'react'
import { useFuel } from '../fuel/store'
import { allowed, LIB } from '../fuel/recipes'
import { Pic } from '../fuel/pic'
import { dayKey } from '../lib/format'
import { go } from '../ui/store'
import { rnd, seedOf } from './model'
import { Rail, Sect } from './ui'

/** Rezepte zum laufenden Programm. Nur mit FUEL und nur, was zu den dort eingetragenen Vorlieben passt. */
export default function Meals() { const { cfg } = useFuel(); const day = dayKey(); const l = useMemo(() => { const r = rnd(seedOf(`meal|${day}`)); return LIB.filter(x => allowed(x, cfg.prefs, cfg.hide) && (x.n.p ?? 0) >= 25).map(x => ({ x, k: r() })).sort((a, b) => a.k - b.k).slice(0, 5).map(o => o.x) }, [cfg.prefs, cfg.hide, day]); return l.length ? <Sect title="Dazu passende Rezepte"><Rail>{l.map(x => <button key={x.id} className="press w-[148px] text-left" onClick={() => go(`/fuel/rezept/${x.id}`)}><Pic r={x} small className="aspect-square" /><span className="block mt-2 text-[14px] leading-snug line-clamp-2">{x.name}</span></button>)}</Rail></Sect> : null }
