import { useMemo, useState, type ReactNode } from 'react'
import { series } from '../lib/adapt'
import { addDays, dateShort, fromKey } from '../lib/format'
import { allOf, correct, NAMES } from '../lib/sources'
import type { Vital } from '../lib/usevital'
import { useData } from '../lib/data'
import { LineC } from '../ui/charts'
import { Chips, NumRow, Row, Seg, Sheet } from '../ui/kit'

/** Gemeinsame Form der Detailansichten: Zahl, ein Satz, Verlauf, dann Einzelheiten ohne eigene Boxen */
export const Detail = ({ title, v, label, sub, children, onClose }: { title: string; v: ReactNode; label?: string; sub?: ReactNode; children: ReactNode; onClose: () => void }) => <Sheet title={title} onClose={onClose}><div className="text-[64px] leading-[.95] font-light tracking-[-.065em]" data-testid="hero">{v}</div>{label && <p className="text-[17px] font-medium tracking-[-.02em] mt-2">{label}</p>}{sub && <p className="sub leading-relaxed mt-0.5 max-w-[42ch]">{sub}</p>}{children}</Sheet>
/** Zeilen von Rand zu Rand, nur durch Linien getrennt */
export const Flat = ({ children, title }: { children: ReactNode; title?: string }) => <>{title && <p className="sub mt-7">{title}</p>}<div className={`rows -mx-[18px] ${title ? 'mt-1' : 'mt-5'}`}>{children}</div></>
/** Erklärung auf Wunsch */
export function Info({ children }: { children: ReactNode }) { const [o, so] = useState(false); return <div className="mt-5"><button className="link" aria-expanded={o} onClick={() => so(!o)}>So wird gerechnet</button>{o && <div className="grow"><p className="sub leading-relaxed">{children}</p></div>}</div> }
export const SPAN = { '7': 7, '30': 30, '90': 91 } as const; export type Span = keyof typeof SPAN
export const SpanSeg = ({ v, set }: { v: Span; set: (v: Span) => void }) => <Seg label="Zeitraum" value={v} set={set} options={[['7', 'Woche'], ['30', 'Monat'], ['90', '3 Monate']]} />
export const points = (l: { day: string; v: number }[]) => l.map(p => ({ x: fromKey(p.day).getTime(), y: Math.round(p.v * 100) / 100 }))
/** Verlauf mit einem Zeitraum. Mehrere Messwerte lassen sich darunter umschalten. */
export function Trend({ x, keys }: { x: Vital; keys: [string, string, (v: number) => string][] }) {
  const [span, setSpan] = useState<Span>('30'); const [t, setT] = useState(keys[0][0]); const l = useMemo(() => keys.map(k => ({ k, p: points(series(x.ix, k[0], addDays(x.day, 1 - SPAN[span]), x.day, x.cfg, x.k)) })).filter(y => y.p.length > 1), [x.ix, x.day, x.cfg, x.k, span]); const cur = l.find(y => y.k[0] === t) ?? l[0] // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="mt-6">{cur ? <div className="-mx-1"><LineC data={cur.p} fmt={cur.k[2]} height={138} /></div> : <p className="sub py-6">Der Verlauf erscheint, sobald es mehrere Werte gibt.</p>}<div className="mt-3"><SpanSeg v={span} set={setSpan} /></div>{l.length > 1 && <div className="mt-3"><Chips wrap label="Messwert" value={cur!.k[0]} set={setT} options={l.map(y => [y.k[0], y.k[1]] as [string, string])} /></div>}</div>
}
/** Herkunft eines Werts und die Möglichkeit, ihn zu berichtigen. Der Messwert bleibt erhalten. */
export function Origin({ x, k, label, unit, step = 1, fmt }: { x: Vital; k: string; label: string; unit: string; step?: number; fmt: (v: number) => string }) {
  const { body } = useData(); if (x.demo) return null; const at = x.day; const e = body.find(b => b.id === `${k}:${at}`); const more = Object.entries(allOf(e)).filter(([s]) => s !== e?.src).map(([s, v]) => `${NAMES[s] ?? s} ${fmt(v!)}`)
  return <><NumRow label={label} sub={e?.src ? `${NAMES[e.src] ?? e.src}${more.length ? `, auch ${more.join(', ')}` : ''}` : `Für ${dateShort(at)} eintragen`} unit={unit} step={step} mode={step === 1 ? 'int' : undefined} value={e ? Math.round(e.value * 100) / 100 : null} set={v => void correct(k, at, v)} />{e?.src === 'own' && <Row label="Eigene Angabe entfernen" chevron={false} onClick={() => void correct(k, at, null)} />}</>
}
