import { ChevronRight } from 'lucide-react'
import { may } from '../lib/consent'
import { useData } from '../lib/data'
import { useActive } from '../lib/active'
import { hm, num } from '../lib/format'
import { adaptOn } from '../lib/adaptday'
import { useVital } from '../lib/usevital'
import { advice, night } from '../lib/vital'
import { go } from '../ui/store'

/** Kurzer Stand auf Home. Mit ADAPT steht die Erholung schon in dessen Karte und wird hier nicht wiederholt. */
export default function BandCard() { const d = useData(); const live = useActive(); return live || !may('health') ? null : <Inner d={d} /> }
function Inner({ d }: { d: ReturnType<typeof useData> }) {
  const x = useVital(d); const n = night(x.ix, x.day); const r = x.ready; const adapt = adaptOn(d.settings); if (!n && r.score == null && !x.strain.score) return null
  const f = [...(adapt ? [] : [['Regeneration', r.score == null ? '–' : String(r.score)]]), ['Belastung', num(x.strain.score, 1)], ['Schlaf', n ? hm(n.h * 3600) : '–']]
  return <button className="glass press w-full text-left mt-4 px-[18px] pt-4 pb-4" onClick={() => go('/band')} aria-label={`RØK Band. ${f.map(y => y.join(' ')).join(', ')}`}><span className="flex items-start"><span className="flex-1 grid gap-3" style={{ gridTemplateColumns: `repeat(${f.length}, 1fr)` }}>{f.map(([l, v]) => <span key={l}><span className="block text-[28px] leading-none font-light tracking-[-.05em]">{v}</span><span className="sub block mt-1.5">{l}</span></span>)}</span><ChevronRight size={17} strokeWidth={1.6} className="opacity-50 shrink-0 mt-1.5" /></span>{!adapt && r.score != null && <span className="block text-[14.5px] leading-snug text-[var(--ink-2)] mt-3.5">{advice(r, x.strain, { planned: x.planned, done: x.done }, true)}</span>}</button>
}
