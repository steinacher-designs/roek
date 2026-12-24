import { useId } from 'react'
import { createPortal } from 'react-dom'
import type { Award } from '../lib/types'
import { dateFull } from '../lib/format'
import { createReveal } from './reveal'
import { Btn } from './kit'
import { useStore } from './store'
import { Wordmark } from './brand'

export const reveal = createReveal()
/** Gravierte Zeichen im Raster 48 × 48 */
const SYM: Record<string, string> = {
  blocks: 'M8 40h32M12 40V28h10v12M26 40V28h10v12M19 28V16h10v12', bars: 'M10 40V26M19 40V20M28 40V14M37 40V8M6 40h36', plate: 'M24 6a18 18 0 1 0 0 36 18 18 0 0 0 0-36ZM24 11.5a12.5 12.5 0 1 0 0 25 12.5 12.5 0 0 0 0-25ZM24 20a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z',
  path: 'M9 40c0-9 13-7 13-15S11 17 11 11h0M39 8c0 9-10 8-10 16s9 7 9 16M24 6v4M24 38v4', cross: 'M7 32 32 7M16 41 41 16M12 27l9 9M27 12l9 9M7 32l9 9M32 7l9 9', chevrons: 'M10 18 24 8l14 10M10 28l14-10 14 10M10 38l14-10 14 10',
  weight: 'M12 40h24l-4-22H16l-4 22ZM19 18a5 5 0 1 1 10 0M19 30h10', half: 'M24 7a17 17 0 1 0 0 34V7ZM24 7a17 17 0 0 1 0 34M31 12v24M37 16v16', wheel: 'M24 7a17 17 0 1 0 0 34 17 17 0 0 0 0-34ZM24 21a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM24 7v14M24 27v14M7 24h14M27 24h14M12 12l10 10M26 26l10 10M36 12 26 22M22 26 12 36',
  peak: 'M5 39 19 13l8 14 5-8 11 20H5ZM14 22l5 4 4-3', steps: 'M7 40h9V31h9v-9h9v-9h8M34 7h8v8', dial: 'M24 42a16 16 0 1 0 0-32 16 16 0 0 0 0 32ZM20 5h8M24 5v5M24 26l7-8M37 11l3 3',
}
const SHAPES = [
  'M60 5 107.6 32.5v55L60 115 12.4 87.5v-55Z', // Sechskant
  'M60 5a55 55 0 1 1 0 110A55 55 0 0 1 60 5Z', // Scheibe
  'M24 8h72a16 16 0 0 1 16 16v72a16 16 0 0 1-16 16H24A16 16 0 0 1 8 96V24A16 16 0 0 1 24 8Z', // Platte
  'M36 6h48l30 30v48l-30 30H36L6 84V36Z', // Achtkant
]
const SHAPE_OF: Record<string, number> = { blocks: 2, bars: 0, plate: 1, path: 3, cross: 0, chevrons: 2, weight: 3, half: 1, wheel: 1, peak: 0, steps: 2, dial: 1 }
const METAL = [['#7f827b', '#4c4f49', '#696c65'], ['#5b5e58', '#2f322d', '#474a44'], ['#8b8472', '#575142', '#736c5b']]
const HOLES: [number, number][][] = [[[60, 14], [60, 106]], [], [[21, 21], [99, 21], [21, 99], [99, 99]], [[14, 60], [106, 60]]]

/** Metallplakette: gebürstete Fläche, gefräste Kante, vertiefte Gravur */
export function Plaque({ symbol, serial, locked, size = 96, metal }: { symbol: string; serial?: number; locked?: boolean; size?: number; metal?: number }) {
  const id = useId().replace(/:/g, ''); const s = SHAPE_OF[symbol] ?? 1; const m = METAL[locked ? 1 : metal ?? (serial ?? 0) % 3]; const path = SYM[symbol] ?? SYM.plate
  const eng = (dy: number, c: string, o = 1) => <path d={path} transform={`translate(${60 - 24 * 1.12} ${(serial ? 52 : 60) - 24 * 1.12 + dy}) scale(1.12)`} fill="none" stroke={c} strokeOpacity={o} strokeWidth="2.5" strokeLinecap="square" strokeLinejoin="miter" />
  return <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden style={{ opacity: locked ? 0.42 : 1 }}>
    <defs>
      <linearGradient id={`g${id}`} x1="0" y1="0" x2=".35" y2="1"><stop offset="0" stopColor={m[0]} /><stop offset=".55" stopColor={m[1]} /><stop offset="1" stopColor={m[2]} /></linearGradient>
      <pattern id={`b${id}`} width="120" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(-12)"><path d="M0 .5h120M0 2.2h90M20 3.6h100M0 5.1h60M70 5.9h50" stroke="#fff" strokeOpacity=".07" strokeWidth=".5" /><path d="M0 1.4h120M30 2.9h90M0 4.4h75" stroke="#000" strokeOpacity=".16" strokeWidth=".5" /></pattern>
    </defs>
    <path d={SHAPES[s]} fill={`url(#g${id})`} /><path d={SHAPES[s]} fill={`url(#b${id})`} />
    <path d={SHAPES[s]} fill="none" stroke="#000" strokeOpacity=".45" strokeWidth="1.4" /><path d={SHAPES[s]} transform="translate(60 60) scale(.925) translate(-60 -60)" fill="none" stroke="#000" strokeOpacity=".32" strokeWidth="1" /><path d={SHAPES[s]} transform="translate(60 60.9) scale(.925) translate(-60 -60)" fill="none" stroke="#fff" strokeOpacity=".09" strokeWidth=".8" />
    {HOLES[s].map(([x, y]) => <g key={`${x}${y}`}><circle cx={x} cy={y} r="2.6" fill="#0c0e0b" /><circle cx={x} cy={y + .6} r="2.6" fill="none" stroke="#fff" strokeOpacity=".14" strokeWidth=".6" /></g>)}
    {eng(1.1, '#fff', 0.17)}{eng(0, '#10120f', 0.86)}
    {serial != null && <><text x="60" y="97.6" textAnchor="middle" fontSize="7.6" fontFamily="IBM Plex Mono" letterSpacing=".6" fill="#fff" fillOpacity=".16">{String(serial).padStart(4, '0')}</text><text x="60" y="97" textAnchor="middle" fontSize="7.6" fontFamily="IBM Plex Mono" letterSpacing=".6" fill="#10120f" fillOpacity=".88">{String(serial).padStart(4, '0')}</text></>}
  </svg>
}
export function AwardDetail({ a }: { a: Award }) {
  return <div className="text-center"><div className="flex justify-center py-6"><Plaque symbol={a.symbol} serial={a.serial} size={216} /></div><h2 className="h1 !text-[29px]">{a.name}</h2><p className="sub mt-1.5 text-[15px]">{a.detail}</p>
    <dl className="rows text-left mt-6 -mx-[18px] border-t border-[var(--line)]">{([['Leistung', a.value], ['Erreicht am', dateFull(a.date)], a.pr ? ['Aktuelle Bestleistung', a.pr] : null, ['Seriennummer', `RØK ${String(a.serial).padStart(4, '0')}`]] as ([string, string] | null)[]).filter(x => !!x).map(([k, v]) => <div className="row !min-h-[48px]" key={k}><dt className="flex-1 text-[var(--ink-2)]">{k}</dt><dd className="mono">{v}</dd></div>)}</dl><Wordmark height={13} className="mx-auto mt-6 opacity-50" /></div>
}
export function AwardReveal() {
  const q = useStore(reveal.store); const a = q[0]; if (!a) return null
  return createPortal(<div key={a.id} className="fixed inset-0 z-[95] bg-[rgba(10,12,10,.8)] backdrop-blur-2xl flex flex-col items-center justify-center px-8 text-center" role="dialog" aria-modal="true" aria-label={`Auszeichnung ${a.name}`} style={{ animation: 'fade .3s' }}>
    <div style={{ animation: 'plaque .62s var(--ease)' }}><Plaque symbol={a.symbol} serial={a.serial} size={236} /></div><h2 className="h1 mt-9">{a.name}</h2><p className="text-[var(--ink-2)] mt-2">{a.detail}</p><p className="mono text-[14px] dim mt-4">{dateFull(a.date)}</p>
    <Btn className="mt-10 min-w-[220px]" onClick={reveal.next} autoFocus>{q.length > 1 ? `Nächste, noch ${q.length - 1}` : 'Ins Archiv legen'}</Btn>
  </div>, document.body)
}
