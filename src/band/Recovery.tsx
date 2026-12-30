import { useMemo, useState } from 'react'
import { explainReady, QUALITY, series, ZONE } from '../lib/adapt'
import { adaptOn } from '../lib/adaptday'
import { useData } from '../lib/data'
import { flag } from '../lib/remote'
import { addDays, dayKey, fromKey, hms, num, plural } from '../lib/format'
import { isWork } from '../lib/calc'
import { dayBurn, burnIndex, energyCfg, maxHrOf, personOf, round } from '../lib/energy'
import { cardio, pulseLoad, total } from '../lib/adapt'
import { advice, scale, zones } from '../lib/vital'
import { Bar, TONE } from '../ui/adapt'
import { BarC, LineC } from '../ui/charts'
import { Card, Chips, Row, Rows, Section, Seg } from '../ui/kit'
import { go } from '../ui/store'
import { Hair, Lines, ZoneLines } from '../ui/vital'
import { Frame, Hero, useDay } from './Today'

export const SPAN = { '7': 7, '30': 30, '90': 91 } as const; export type Span = keyof typeof SPAN
export const SpanSeg = ({ v, set }: { v: Span; set: (v: Span) => void }) => <div className="mt-8"><Seg label="Zeitraum" value={v} set={set} options={[['7', 'Woche'], ['30', 'Monat'], ['90', '3 Monate']]} /></div>
export const points = (l: { day: string; v: number }[]) => l.map(p => ({ x: fromKey(p.day).getTime(), y: Math.round(p.v * 100) / 100 }))
const T: [string, string, (v: number) => string][] = [['ready', 'Erholung', v => num(v, 0)], ['rhr', 'Ruhepuls', v => `${num(v, 0)} bpm`], ['hrv', 'HRV', v => `${num(v, 0)} ms`], ['stress', 'Stress', v => num(v, 0)], ['bb', 'Body Battery', v => num(v, 0)]]
export function Recovery() {
  const { d, x } = useDay(); const [span, setSpan] = useState<Span>('30'); const [t, setT] = useState('ready'); const r = x.ready; const on = adaptOn(d.settings); const miss = r.missing.filter(m => on || !m.startsWith('Check-in'))
  const l = useMemo(() => T.map(k => ({ k, p: points(series(x.ix, k[0], addDays(x.day, 1 - SPAN[span]), x.day, x.cfg, x.k)) })).filter(y => y.p.length > 1), [x.ix, x.day, x.cfg, x.k, span]); const cur = l.find(y => y.k[0] === t) ?? l[0]
  return <Frame title="Erholung" demo={x.demo}><Hero v={r.score ?? '–'} label={r.score == null ? 'Noch zu wenig Daten' : ZONE[r.zone!]} sub={explainReady(r)}><Hair v={r.score} max={100} band={[62, 80]} tone={r.zone ? TONE[r.zone] : undefined} /><p className="sub mt-2">70 ist ein gewöhnlicher Tag für dich.{r.quality ? ` ${QUALITY[r.quality]}.` : ''}</p></Hero>
    <Card className="px-[18px] py-4 mt-6"><p className="leading-relaxed">{advice(r, x.strain, { planned: x.planned, done: x.done })}</p></Card>
    {!!r.factors.length && <Section title="Was heute zählt"><Card className="rows">{r.factors.map(f => <Bar key={f.id} f={f} />)}</Card></Section>}{(!!miss.length || !!r.ignored.length) && <p className="sub mt-2 px-1 leading-relaxed">{!!miss.length && `Fehlt: ${miss.join(', ')}. `}{!!r.ignored.length && `Unplausibel und nicht gewertet: ${r.ignored.join(', ')}.`}</p>}
    <SpanSeg v={span} set={setSpan} />{cur ? <Card className="px-4 pt-3 pb-3 mt-3"><LineC data={cur.p} fmt={cur.k[2]} height={190} />{l.length > 1 && <div className="mt-2"><Chips wrap label="Messwert" value={cur.k[0]} set={setT} options={l.map(y => [y.k[0], y.k[1]] as [string, string])} /></div>}</Card> : <p className="sub mt-4 px-1">In diesem Zeitraum gibt es noch zu wenig Werte.</p>}
    {!x.demo && flag('adapt') && <Rows className="mt-6"><Row label="RØK ADAPT" sub={on ? 'Dieselbe Zahl, mit Vorschlägen für dein Training' : 'Passt dein Training an diese Zahl an, wenn du möchtest'} chevron onClick={() => go(on ? '/adapt' : '/adapt/einstellungen')} /></Rows>}
    <p className="sub mt-6 px-1 leading-relaxed">Verglichen wird nur mit deinen eigenen Werten der letzten 45 Tage. Das ist eine Orientierung und keine medizinische Diagnose.</p></Frame>
}

export function Load() {
  const { x } = useDay(); const d = useData(); const [span, setSpan] = useState<Span>('7'); const s = x.strain; const max = maxHrOf(d.settings); const e = energyCfg(d.settings)
  const S = d.sessions.filter(y => y.status === 'done' && dayKey(y.startedAt) === x.day); const A = d.activities.filter(y => y.day === x.day)
  const z = useMemo(() => { const o = [0, 0, 0, 0, 0]; let any = false; for (const y of S) { const q = zones(y.watch?.hr, max); if (q) { any = true; q.forEach((v, i) => (o[i] += v)) } } for (const y of A) if (y.hrZones?.some(Boolean)) { any = true; y.hrZones.forEach((v, i) => (o[i] += v / 60)) } return any ? o : null }, [d.sessions, d.activities, x.day, max]) // eslint-disable-line react-hooks/exhaustive-deps
  const units = [...S.map(y => ({ id: y.id, name: y.name, at: y.startedAt, to: `/log/${y.id}`, sub: `${hms(y.duration)}${y.watch?.avgHr ? `, Ø ${num(y.watch.avgHr, 0)} bpm` : ''}`, v: y.exercises.reduce((n, q) => n + q.sets.filter(w => w.done && isWork(w)).length, 0) + pulseLoad(y.watch?.hr, max) })), ...A.map(y => ({ id: y.id, name: y.name, at: y.startedAt, to: `/aktivitaet/${y.id}`, sub: `${hms(y.moving ?? y.duration)}${y.avgHr ? `, Ø ${num(y.avgHr, 0)} bpm` : ''}`, v: cardio(y, max) }))].sort((a, b) => a.at - b.at)
  const n = SPAN[span]; const bars = useMemo(() => Array.from({ length: n }, (_, i) => addDays(x.day, i - n + 1)).map(k => ({ k: n === 7 ? fromKey(k).toLocaleDateString('de-DE', { weekday: 'short' }) : fromKey(k).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' }), label: fromKey(k).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }), n: scale(total(x.ix, k)) })), [x.ix, x.day, n])
  const burn = useMemo(() => (e.on && flag('energy') && !x.demo ? dayBurn(x.day, burnIndex(d), personOf(d.settings, d.body, d.bodyWeight)) : null), [d, e.on, x.day, x.demo])
  const kinds = [{ label: 'Muskeln', v: s.muscle }, { label: 'Herz und Kreislauf', v: s.cardio }, { label: 'Alltag', v: s.move }]; const all = kinds.reduce((a, b) => a + b.v, 0)
  return <Frame title="Belastung" demo={x.demo}><Hero v={num(s.score, 1)} label={s.target ? (s.score > s.target[1] ? 'Mehr als heute passend' : s.score >= s.target[0] ? 'Passt zu deiner Erholung' : `Passend wären ${num(s.target[0], 0)} bis ${num(s.target[1], 0)}`) : 'Heute bis jetzt'} sub={s.target ? undefined : 'Ein persönliches Ziel gibt es ab acht Trainingstagen in sechs Wochen.'}><Hair v={s.score} max={20} band={s.target} /><p className="sub flex justify-between mt-2"><span>0</span><span>20</span></p></Hero>
    <Section title="Woher sie kommt"><Card className="px-[18px] py-4">{all > 0 ? <Lines l={kinds.map(k => ({ ...k, text: `${num((k.v / all) * 100, 0)} %` }))} /> : <p className="text-[var(--ink-2)]">Heute noch kein Training und keine Bewegung über dem, was für dich üblich ist.</p>}</Card></Section>
    {!!units.length && <Section title="Heute"><Rows>{units.map(u => <Row key={u.id} label={u.name} sub={u.sub} value={num(scale(u.v), 1)} chevron onClick={() => go(u.to)} />)}</Rows></Section>}
    {z && <Section title="Pulszonen"><Card className="px-[18px] py-4"><ZoneLines z={z} /></Card></Section>}
    <SpanSeg v={span} set={setSpan} /><Card className="px-4 pt-3 pb-3 mt-3"><BarC data={bars} fmt={v => num(v, 1)} height={170} series={[{ key: 'n', name: 'Belastung', color: 'var(--accent)' }]} /></Card><p className="sub mt-2 px-1">{plural(bars.filter(b => b.n > 0).length, 'Tag', 'Tage')} mit Belastung.</p>
    {burn && <Rows className="mt-6"><Row label="Aktive Kalorien" sub="Heute bis jetzt, geschätzt" value={`${num(round(burn.active), 0)} kcal`} chevron onClick={() => go('/verbrauch')} /></Rows>}
    <p className="sub mt-6 px-1 leading-relaxed">Gerechnet aus Arbeitssätzen, Ausdauerzeit, Puls und Schritten über deinem üblichen Tag. Je höher die Zahl, desto mehr braucht der nächste Punkt. Der passende Bereich richtet sich nach deinem üblichen Trainingstag und deiner Erholung.</p></Frame>
}
