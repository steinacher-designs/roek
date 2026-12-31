import type { ReactNode } from 'react'
import type { Session } from '../lib/types'
import { useData } from '../lib/data'
import { pulseLoad } from '../lib/adapt'
import { maxHrOf } from '../lib/energy'
import { hm, num } from '../lib/format'
import { pulseDrop, scale, ZONES, zones } from '../lib/vital'
import { Card, Row, Rows, Section } from './kit'
import { go } from './store'

const pc = (v: number, a: number, b: number) => `${Math.max(0, Math.min(100, ((v - a) / (b - a)) * 100))}%`
/** Haarlinie mit Marke. Der hellere Abschnitt ist der übliche oder passende Bereich. */
export function Hair({ v, min = 0, max, band, tone = 'var(--accent)' }: { v: number | null; min?: number; max: number; band?: [number, number] | null; tone?: string }) {
  return <span className="relative block h-[11px]" aria-hidden><span className="absolute inset-x-0 top-[5px] h-px bg-white/[.13]" />{band && <span className="absolute top-[4.5px] h-[2px] rounded-full bg-white/[.34]" style={{ left: pc(band[0], min, max), right: `calc(100% - ${pc(band[1], min, max)})` }} />}{v != null && <span className="absolute top-0 w-[2px] h-[11px] rounded-full -ml-px" style={{ left: pc(v, min, max), background: tone, transition: 'left .6s cubic-bezier(.22,.8,.24,1)' }} />}</span>
}
/** Anteile als feine Balken untereinander */
export const Lines = ({ l, max }: { max?: number; l: { label: ReactNode; v: number; text: string; color?: string }[] }) => { const m = max ?? Math.max(...l.map(x => x.v), 0.001); return <div className="grid gap-3.5">{l.map((x, i) => <div key={i}><div className="flex justify-between gap-3 text-[15px]"><span>{x.label}</span><span className="text-[var(--ink-2)]">{x.text}</span></div><span className="block h-[2px] rounded-full bg-white/[.09] mt-2" aria-hidden><span className="block h-full rounded-full" style={{ width: `${(x.v / m) * 100}%`, background: x.color ?? 'var(--accent)' }} /></span></div>)}</div> }
const ZC = ['#6f7d80', '#8d9a86', '#a9b39a', '#c0ab83', '#c08066']
export const ZoneLines = ({ z }: { z: number[] }) => <Lines l={z.map((v, i) => ({ label: ZONES[i], v, text: `${num(v, v < 10 ? 1 : 0)} min`, color: ZC[i] })).reverse()} />
/** Pulsverlauf als feine Linie. Wo nicht sicher gemessen wurde, bleibt eine Lücke. */
export function Curve({ hr, marks = [], label }: { hr: (number | null)[]; marks?: number[]; label: string }) {
  const v = hr.filter((x): x is number => !!x); if (v.length < 2) return null; const lo = Math.max(30, Math.min(...v) - 8); const hi = Math.max(...v) + 8; const W = 320; const H = 120; const x = (i: number) => (i / Math.max(1, hr.length - 1)) * W; const y = (n: number) => H - ((n - lo) / (hi - lo)) * H
  let p = ''; let gap = 9; hr.forEach((n, i) => { if (!n) { gap++; return } p += `${gap > 2 ? 'M' : 'L'}${x(i).toFixed(1)} ${y(n).toFixed(1)}`; gap = 0 })
  return <figure><svg viewBox={`0 -4 ${W} ${H + 8}`} className="w-full h-[128px] block" preserveAspectRatio="none" role="img" aria-label={label}>{marks.map((m, i) => <line key={i} x1={x(m)} x2={x(m)} y1={H - 5} y2={H} stroke="rgba(233,232,225,.38)" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}<path d={p} fill="none" stroke="#c08066" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" /></svg><figcaption className="sub flex justify-between mt-1.5"><span>min. {Math.min(...v)}</span><span>max. {Math.max(...v)} bpm</span></figcaption></figure>
}
/** Puls eines gespeicherten Krafttrainings: Verlauf, Zonen, Belastung und Erholung zwischen den Sätzen */
export function SessionPulse({ s }: { s: Session }) {
  const d = useData(); const hr = s.watch?.hr; if (!hr || hr.filter(Boolean).length < 4) return null; const max = maxHrOf(d.settings); const z = zones(hr, max); const at = s.exercises.flatMap(e => e.sets.filter(x => x.done && x.doneAt).map(x => x.doneAt!)); const drop = pulseDrop(s.startedAt, hr, at); const extra = pulseLoad(hr, max)
  return <Section title="Puls"><Card className="px-[18px] pt-4 pb-3.5"><Curve hr={hr} marks={at.map(t => (t - s.startedAt) / 30e3).filter(i => i >= 0 && i < hr.length)} label="Pulsverlauf im Training, Striche markieren Sätze" /></Card>
    {z ? <Card className="px-[18px] py-4 mt-3"><ZoneLines z={z} /></Card> : <Rows className="mt-3"><Row label="Pulszonen" sub="Dafür fehlt dein Geburtsjahr oder Maximalpuls" chevron onClick={() => go('/verbrauch/einstellungen')} /></Rows>}
    {(drop != null || extra > 0) && <Rows className="mt-3">{drop != null && <Row label="Erholung zwischen den Sätzen" sub="So weit sinkt der Puls meist in der ersten Minute" value={`${drop} Schläge`} />}{extra > 0 && <Row label="Belastung für Herz und Kreislauf" sub="Zusätzlich zu den Sätzen, Skala 0 bis 20" value={num(scale(extra), 1)} />}</Rows>}</Section>
}
export const hours = (v: number) => `${hm(v * 3600)} h`
