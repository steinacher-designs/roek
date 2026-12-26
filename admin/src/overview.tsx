import { useState } from 'react'
import { Bars, Chart, csv, CsvBtn, date, go, Head, may, nf, Pair, Part, range, RangePick, span, stamp, State, Switch, useApi, useMinute, useStore, type Pt, type Step } from './ui'
export interface Metric { now: number | null; prev: number | null; points: Pt[]; before: Pt[] | null }
export interface Over { from: string; to: string; step: Step; since: string | null; users: number; today: number; week: number; month: number; dau: number; wau: number; mau: number; live: number; devices: number; duos: number; battles: number; open: number; fresh: number; versions: [string, number][]; metrics: Record<string, Metric> }
/** Veränderung absolut und in Prozent */
export function Delta({ m, bad, unit = '' }: { m: Metric; bad?: boolean; unit?: string }) {
  if (m.prev == null || m.now == null) return <span className="sub text-right">–</span>; const d = m.now - m.prev; const c = !d ? 'var(--ink-3)' : (d > 0) !== !!bad ? 'var(--sage-ink)' : 'var(--rust)'
  return <span className="mono text-right" style={{ color: c }} title={`${d > 0 ? '+' : ''}${nf(d, 1)}${unit} zum Zeitraum davor`}>{d > 0 ? '+' : ''}{m.prev ? `${nf((d / m.prev) * 100)} %` : nf(d, 1)}</span>
}
const M = [['signups', 'Neue Registrierungen', ''], ['active', 'Aktive Geräte', ''], ['opens', 'App geöffnet', ''], ['done', 'Trainings beendet', ''], ['dur', 'Mittlere Trainingsdauer', ' min'], ['feedback', 'Feedback', ''], ['errors', 'Gemeldete Fehler', '']] as const
export function Explorer({ d, keys, compare }: { d: Over; keys: readonly string[]; compare: boolean }) {
  const [k, set] = useState(keys[0]); const m = d.metrics[k]; const [, label, unit] = M.find(x => x[0] === k)!; const line = k === 'dur'
  const out = () => csv(k, [['Zeitpunkt', label, ...(m.before ? ['Zeitraum davor'] : [])], ...m.points.map((p, i) => [stamp(p[0], d.step, true), p[1], ...(m.before ? [m.before[i]?.[1] ?? null] : [])])])
  return <div className="panel grid lg:grid-cols-[336px_minmax(0,1fr)] overflow-hidden"><div className="rule lg:border-r border-[var(--line)]">{M.filter(x => keys.includes(x[0])).map(([id, l, u]) => <button key={id} className="metric" aria-pressed={id === k} onClick={() => set(id)}><span className="truncate">{l}</span><span className="mono !text-[15px]">{nf(d.metrics[id].now, 1)}{d.metrics[id].now != null && u}</span><Delta m={d.metrics[id]} bad={id === 'errors'} unit={u} /></button>)}</div>
    <div className="p-5 min-w-0 border-t lg:border-t-0 border-[var(--line)]"><div className="flex items-start gap-4 mb-5"><div className="flex-1"><div className="dim mb-2">{label}</div><div className="num">{nf(m.now, 1)}{m.now != null && <span className="text-[17px] tracking-normal dim">{unit}</span>}</div>{m.prev != null && m.now != null && <p className="sub mt-2.5">{m.now === m.prev ? 'Gleich wie im Zeitraum davor' : `${m.now > m.prev ? '+' : '−'}${nf(Math.abs(m.now - m.prev), 1)}${unit} zum Zeitraum davor (${nf(m.prev, 1)}${unit})`}</p>}</div><CsvBtn onClick={out} /></div><Chart pts={m.points} before={compare ? m.before : null} step={d.step} line={line} unit={unit} label={label} /></div></div>
}
export const Since = ({ t }: { t: string | null }) => <p className="sub mt-3 max-w-[78ch]">{t ? `Nutzungswerte gibt es seit ${date(t)} und nur von Geräten, auf denen die Statistik erlaubt wurde. Registrierungen und Feedback sind vollständig.` : 'Noch hat kein Gerät die Nutzungsstatistik erlaubt. Aktive Geräte, App-Starts und Trainings beginnen deshalb bei null. Registrierungen und Feedback sind vollständig.'}</p>
export function Overview() {
  const r = useStore(range); useMinute(); const { data: d, err, load } = useApi<Over>('overview', span(r)); const [cmp, setCmp] = useState(true)
  const w: [string, number][] = d ? [['Heute', d.today], ['Sieben Tage', d.week], ['30 Tage', d.month]] : []; const a: [string, number][] = d ? [['15 Minuten', d.live], ['24 Stunden', d.dau], ['Sieben Tage', d.wau], ['30 Tage', d.mau]] : []
  return <><Head title="Übersicht"><RangePick /></Head>{!d ? <State err={err} load={load} /> : <>
    {err && <p className="mb-4 text-[var(--rust)]" role="status">{err} Angezeigt wird der letzte Stand.</p>}
    <Explorer d={d} keys={M.map(x => x[0])} compare={cmp} />{r.k !== 'all' && <div className="flex items-center gap-3 mt-4"><Switch on={cmp} set={setCmp} label="Zeitraum davor im Diagramm" /><span className="dim">Zeitraum davor im Diagramm</span></div>}<Since t={d.since} />
    <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-x-12 gap-y-10 mt-12">
      <Part title="Registrierungen" sub={`${nf(d.users)} Konten insgesamt`}><Bars rows={w} /></Part><Part title="Aktive Geräte" sub={`${nf(d.devices)} mit erlaubter Statistik`}><Bars rows={a} /></Part>
      <Part title="App-Versionen" sub="Angemeldete Konten, letzte 30 Tage">{d.versions.length ? <Bars rows={d.versions.slice(0, 6).map(([v, n]) => [v || 'unbekannt', n])} total={d.versions.reduce((s, v) => s + v[1], 0)} /> : <p className="sub">Noch hat sich kein Konto mit einer Version gemeldet.</p>}</Part>
      <Part title="Derzeit"><div className="rule -mt-2.5"><Pair k="Aktive DUOs">{nf(d.duos)}</Pair><Pair k="Laufende BATTLEs">{nf(d.battles)}</Pair><Pair k="Offenes Feedback">{may(2) ? <button className="text-left underline underline-offset-4 decoration-[var(--line-2)]" onClick={() => go('feedback')}>{nf(d.open)}{d.fresh > 0 && `, davon ${nf(d.fresh)} neu`}</button> : nf(d.open)}</Pair></div></Part>
    </div></>}</>
}
