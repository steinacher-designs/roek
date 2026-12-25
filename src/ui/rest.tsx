import { useState } from 'react'
import { ChevronDown, ChevronUp, Pause, Play, RotateCcw } from 'lucide-react'
import { active, useActive } from '../lib/active'
import { restLeft } from '../lib/calc'
import { ms } from '../lib/format'
import { go, useNow, useStore, pad } from './store'
import { IconBtn } from './kit'
import { useLeave } from './motion'

/** Satzpause als schwebendes Element. Gerechnet wird aus dem gespeicherten Endzeitpunkt. */
export function RestDock({ compact }: { compact?: boolean }) { return useActive()?.rest ? <Dock compact={compact} /> : null }
function Dock({ compact }: { compact?: boolean }) {
  const ref = useLeave<HTMLDivElement>({ opacity: 0, transform: 'translateY(8px)' }, 180, 38)
  const s = useActive(); const now = useNow(); const [open, setOpen] = useState(false); const typing = !!useStore(pad)
  const r = s?.rest; if (!s || !r) return null
  const left = restLeft(r, now); const over = left <= 0; const f = r.total ? 1 - left / r.total : 1
  const big = open && !typing
  return <div ref={ref} className="dock dock-glass rounded-[28px]" role="timer" aria-label="Satzpause" style={{ ['--nav-bg' as string]: over ? 'color-mix(in srgb, var(--accent) 48%, rgba(30,33,28,.8))' : 'rgba(46,50,42,.8)' }}>
    <div className="flex items-center gap-1 pl-5 pr-2 h-[58px]">
      <button className="flex-1 text-left min-w-0" onClick={() => (compact ? go('/session') : setOpen(!open))} aria-label={compact ? 'Laufendes Training öffnen' : 'Pausentimer erweitern'}><span className="mono text-[24px] font-medium leading-none block">{ms(Math.ceil(left))}</span><span className="block text-[11.5px] leading-none mt-1 text-[var(--ink-2)]">{over ? 'Pause vorbei' : r.pausedLeft != null ? 'angehalten' : 'Satzpause'}</span></button>
      {over ? <button className="chip on press" onClick={() => active.restSkip()}>Weiter</button> : <>{!typing && <button className="chip press !px-3" onClick={() => active.restAdd(-15)} aria-label="15 Sekunden kürzer">−15</button>}<button className="chip press !px-3" onClick={() => active.restAdd(15)} aria-label="15 Sekunden länger">+15</button><button className="chip on press !px-3.5" onClick={() => active.restSkip()} aria-label="Pause überspringen">Überspringen</button></>}
      {!compact && !typing && <IconBtn label={open ? 'Verkleinern' : 'Erweitern'} onClick={() => setOpen(!open)} className="!w-8">{open ? <ChevronDown size={18} /> : <ChevronUp size={18} />}</IconBtn>}
    </div>
    <div className={`expand ${big ? 'open' : ''}`}><div><div className="grid grid-cols-2 gap-2 px-3 pb-3 pt-1" inert={!big}><button className="chip press justify-center !min-h-[46px]" onClick={() => active.restToggle()}>{r.pausedLeft != null ? <Play size={16} /> : <Pause size={16} />}{r.pausedLeft != null ? 'Fortsetzen' : 'Anhalten'}</button><button className="chip press justify-center !min-h-[46px]" onClick={() => active.restRestart()}><RotateCcw size={16} />Neu starten</button></div></div></div>
    <span className="absolute left-0 bottom-0 h-[2px] w-full origin-left" style={{ background: 'var(--accent)', transform: `scaleX(${Math.min(1, Math.max(0, f))})`, transition: 'transform .3s linear' }} />
  </div>
}
