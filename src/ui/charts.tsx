import { useMemo, useState, type ReactNode } from 'react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, ComposedChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { addDays, dateFull, dateShort, dayKey, diffDays, fromKey, num } from '../lib/format'
import { Text } from './kit'

export interface Pt { x: number; y: number; y2?: number | null; note?: string }
const axis = { stroke: 'transparent', tick: { fill: 'rgba(233,232,225,.5)', fontSize: 11.5 }, tickLine: false } as const
const Tip = ({ active, payload, fmt, label2 }: { active?: boolean; payload?: { payload: Pt }[]; fmt: (v: number) => string; label2?: string }) => {
  const p = payload?.find(q => q.payload.y != null || q.payload.y2 != null)?.payload; if (!active || !p) return null
  return <div className="rounded-2xl px-3.5 py-2 bg-[#e4e3da] text-[#171a16] text-[13px]">{p.y != null && <div className="font-medium text-[15px]">{fmt(p.y)}</div>}{p.y2 != null && <div className="opacity-70">{label2}: {fmt(p.y2)}</div>}<div className="opacity-65">{p.note ?? dateFull(p.x)}</div></div>
}
/** Achse mit runden Werten statt krummer Grenzen */
export function nice(lo: number, hi: number): [[number, number], number[]] {
  const span = hi - lo || Math.abs(hi) * 0.1 || 1; const raw = span / 3; const p = 10 ** Math.floor(Math.log10(raw)); const step = [1, 2, 2.5, 5, 10].map(k => k * p).find(k => k >= raw)!
  const a = Math.max(0, Math.floor((lo - span * 0.04) / step) * step); const b = Math.ceil((hi + span * 0.04) / step) * step; const t: number[] = []
  for (let v = a; v <= b + step / 1e6; v += step) t.push(Math.round(v * 1e6) / 1e6)
  return [[a, b], t]
}
/** Linie mit antippbaren Messpunkten. Eine gestrichelte zweite Linie zeigt den Vergleichszeitraum. */
export function LineC({ data, fmt, height = 210, compare, zero, reverse }: { data: Pt[]; fmt: (v: number) => string; height?: number; compare?: string; zero?: boolean; reverse?: boolean }) {
  const ys = data.flatMap(d => [d.y, d.y2]).filter((v): v is number => v != null); if (!ys.length) return <p className="sub py-10 text-center">In diesem Zeitraum gibt es keine Messwerte.</p>
  const lo = Math.min(...ys); const hi = Math.max(...ys); const [dom, ticks] = nice(zero ? 0 : lo, hi)
  const many = data.length > 45
  return <div style={{ height }} className="-ml-1.5"><ResponsiveContainer><ComposedChart data={data} margin={{ top: 10, right: 12, bottom: 0, left: 0 }}><CartesianGrid vertical={false} stroke="rgba(255,255,255,.055)" /><XAxis dataKey="x" type="number" scale="time" domain={data.length > 1 ? ['dataMin', 'dataMax'] : [data[0].x - 864e5, data[0].x + 864e5]} tickFormatter={dateShort} {...axis} minTickGap={46} padding={{ left: 8, right: 8 }} /><YAxis width={46} domain={dom} ticks={ticks} reversed={reverse} tickFormatter={v => fmt(v).replace(/ .*$/, '')} {...axis} /><Tooltip content={<Tip fmt={fmt} label2={compare} />} cursor={{ stroke: 'rgba(233,232,225,.25)' }} trigger="click" />
    {compare && <Line dataKey="y2" connectNulls stroke="#9db0b7" strokeWidth={1.5} strokeDasharray="4 4" dot={false} isAnimationActive={false} />}<Line dataKey="y" connectNulls stroke="var(--accent)" strokeWidth={2} dot={many ? false : { r: 3.2, fill: '#1f221d', stroke: 'var(--accent)', strokeWidth: 1.8 }} activeDot={{ r: 5.5, fill: '#e4e3da', stroke: 'none' }} isAnimationActive={false} /></ComposedChart></ResponsiveContainer></div>
}
export function BarC({ data, fmt, height = 180, series }: { data: { k: string; label?: string; [s: string]: number | string | undefined }[]; fmt: (v: number) => string; height?: number; series: { key: string; name: string; color: string }[] }) {
  return <div><div style={{ height }} className="-ml-1.5"><ResponsiveContainer><BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barCategoryGap="28%"><CartesianGrid vertical={false} stroke="rgba(255,255,255,.055)" /><XAxis dataKey="k" {...axis} interval="preserveStartEnd" minTickGap={18} /><YAxis width={42} {...axis} tickCount={4} tickFormatter={v => num(v, 1)} /><Tooltip trigger="click" cursor={{ fill: 'rgba(255,255,255,.05)' }} content={({ active, payload }) => (active && payload?.length ? <div className="rounded-2xl px-3.5 py-2 bg-[#e4e3da] text-[#171a16] text-[13px]"><div className="opacity-65">{(payload[0].payload as { label?: string }).label}</div>{payload.filter(p => Number(p.value) > 0).map(p => <div key={String(p.dataKey)}><b className="font-medium">{fmt(Number(p.value))}</b> {series.find(s => s.key === p.dataKey)?.name}</div>)}</div> : null)} />{series.map((s, i) => <Bar key={s.key} dataKey={s.key} stackId="a" fill={s.color} radius={i === series.length - 1 ? [4, 4, 0, 0] : 0} isAnimationActive={false} />)}</BarChart></ResponsiveContainer></div>{series.length > 1 && <div className="flex flex-wrap gap-x-5 gap-y-1 mt-2 px-1">{series.map(s => <span key={s.key} className="sub flex items-center gap-2"><span className="w-2 h-2 rounded-full" style={{ background: s.color }} />{s.name}</span>)}</div>}</div>
}
export function Profile({ data, fmt, color, height = 110 }: { data: Pt[]; fmt: (v: number) => string; color: string; height?: number }) {
  const v = data.map(d => d.y); return <div style={{ height }} className="-ml-1.5"><ResponsiveContainer><AreaChart data={data} margin={{ top: 6, right: 6, bottom: 0, left: 0 }}><XAxis dataKey="x" type="number" domain={['dataMin', 'dataMax']} tickFormatter={x => `${num(x, 1)} km`} {...axis} minTickGap={50} /><YAxis width={42} domain={[Math.min(...v) * 0.96, Math.max(...v) * 1.02]} tickFormatter={y => num(y, 0)} {...axis} tickCount={3} /><Tooltip trigger="click" content={<Tip fmt={fmt} />} cursor={{ stroke: 'rgba(233,232,225,.25)' }} /><Area dataKey="y" stroke={color} strokeWidth={1.6} fill={color} fillOpacity={0.14} isAnimationActive={false} /></AreaChart></ResponsiveContainer></div>
}

/* ---------- Zeiträume ---------- */
export const RANGES: [string, string, number][] = [['7', '7 Tage', 7], ['30', '30 Tage', 30], ['90', '3 Monate', 91], ['180', '6 Monate', 182], ['365', '1 Jahr', 365], ['all', 'Gesamt', 0], ['own', 'Eigener', 0]]
export interface Range { from: string; to: string; prevFrom: string; prevTo: string; compare: boolean; all: boolean; label: string }
export function useRange(init = '90'): [Range, ReactNode] {
  const [k, setK] = useState(init); const t = dayKey(); const [a, setA] = useState(addDays(t, -60)); const [b, setB] = useState(t); const [cmp, setCmp] = useState(false); const [ca, setCa] = useState(''); const [cb, setCb] = useState('')
  const r = useMemo<Range>(() => {
    const def = RANGES.find(x => x[0] === k)!; const from = k === 'all' ? '1970-01-01' : k === 'own' ? a : addDays(t, -def[2] + 1); const to = k === 'own' ? b || t : t; const len = k === 'all' ? 0 : Math.max(1, diffDays(to, from) + 1)
    return { from, to, prevFrom: k === 'own' && ca ? ca : addDays(from, -len), prevTo: k === 'own' && cb ? cb : addDays(from, -1), compare: cmp && k !== 'all', all: k === 'all', label: def[1] }
  }, [k, a, b, t, cmp, ca, cb])
  return [r, <div className="grid gap-2" key="r"><div className="scroller" role="group" aria-label="Zeitraum">{RANGES.map(([id, l]) => <button key={id} className="chip press shrink-0" aria-pressed={k === id} onClick={() => setK(id)}>{l}</button>)}{k !== 'all' && <button className="chip press shrink-0" aria-pressed={cmp} onClick={() => setCmp(!cmp)}>Vergleichen</button>}</div>{k === 'own' && <div className="grid grid-cols-2 gap-2"><Text type="date" label="Von" value={a} set={setA} /><Text type="date" label="Bis" value={b} set={setB} />{cmp && <><Text type="date" label="Vergleich von" value={ca || r.prevFrom} set={setCa} /><Text type="date" label="Vergleich bis" value={cb || r.prevTo} set={setCb} /></>}</div>}</div>]
}
/** Punkte des aktuellen und des Vergleichszeitraums auf dieselbe Zeitachse legen */
export function overlay<T>(items: T[], day: (x: T) => string, val: (x: T) => number | null, r: Range): Pt[] {
  const out: Pt[] = []; const off = diffDays(r.from, r.prevFrom) * 864e5
  for (const it of items) { const d = day(it); const y = val(it); if (y == null) continue; const x = fromKey(d).getTime(); if (d >= r.from && d <= r.to) out.push({ x, y }); else if (r.compare && d >= r.prevFrom && d <= r.prevTo) out.push({ x: x + off, y: null as unknown as number, y2: y, note: `${dateFull(x)}` }) }
  return out.sort((p, q) => p.x - q.x)
}
