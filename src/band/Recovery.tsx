import { useMemo, useState } from 'react'
import { cardio, explainReady, pulseLoad, QUALITY, total, ZONE } from '../lib/adapt'
import { adaptOn } from '../lib/adaptday'
import { useData } from '../lib/data'
import { flag } from '../lib/remote'
import { addDays, dayKey, fromKey, hms, num } from '../lib/format'
import { isWork } from '../lib/calc'
import { maxHrOf } from '../lib/energy'
import { scale, zones, type Strain } from '../lib/vital'
import { Bar, TONE } from '../ui/adapt'
import { BarC } from '../ui/charts'
import { Row } from '../ui/kit'
import { go } from '../ui/store'
import { Hair, Lines, ZoneLines } from '../ui/vital'
import { Detail, Flat, Info, SPAN, SpanSeg, Trend, type Span } from './parts'
import { useDay } from './Today'

const whole = (u: string) => (v: number) => `${num(v, 0)}${u}`
const KEYS: [string, string, (v: number) => string][] = [['ready', 'Regeneration', whole('')], ['rhr', 'Ruhepuls', whole(' bpm')], ['hrv', 'HRV', whole(' ms')], ['stress', 'Stress', whole('')], ['bb', 'Body Battery', whole('')]]
export function Recovery({ onClose }: { onClose: () => void }) {
  const { d, x } = useDay(); const r = x.ready; const on = adaptOn(d.settings); const miss = r.missing.filter(m => on || !m.startsWith('Check-in'))
  return <Detail title="Regeneration" v={r.score ?? '–'} label={r.score == null ? 'Noch zu wenig Daten' : ZONE[r.zone!]} sub={explainReady(r)} onClose={onClose}>{r.score != null && <div className="mt-5"><Hair v={r.score} max={100} band={[62, 80]} tone={r.zone ? TONE[r.zone] : undefined} /></div>}
    <Trend x={x} keys={KEYS} />{!!r.factors.length && <Flat title="Was heute zählt">{r.factors.map(f => <Bar key={f.id} f={f} />)}</Flat>}
    {!x.demo && flag('adapt') && <Flat><Row label="RØK ADAPT" sub={on ? 'Passt dein Training an' : 'Training automatisch anpassen'} chevron onClick={() => go(on ? '/adapt' : '/adapt/einstellungen')} /></Flat>}
    <Info>Verglichen wird nur mit deinen eigenen Werten der letzten 45 Tage. 70 ist ein gewöhnlicher Tag für dich.{r.quality ? ` ${QUALITY[r.quality]}.` : ''}{miss.length ? ` Fehlt: ${miss.join(', ')}.` : ''}{r.ignored.length ? ` Unplausibel und nicht gewertet: ${r.ignored.join(', ')}.` : ''} Eine Orientierung, keine medizinische Diagnose.</Info></Detail>
}

export const loadWord = (s: Strain) => (!s.score ? 'Noch nichts' : !s.target ? '' : s.score > s.target[1] ? 'Mehr als passend' : s.score >= s.target[0] ? 'Passend' : 'Noch Luft')
export function Load({ onClose }: { onClose: () => void }) {
  const { x } = useDay(); const d = useData(); const [span, setSpan] = useState<Span>('7'); const s = x.strain; const max = maxHrOf(d.settings)
  const S = d.sessions.filter(y => y.status === 'done' && dayKey(y.startedAt) === x.day); const A = d.activities.filter(y => y.day === x.day)
  const z = useMemo(() => { const o = [0, 0, 0, 0, 0]; let any = false; for (const y of S) { const q = zones(y.watch?.hr, max); if (q) { any = true; q.forEach((v, i) => (o[i] += v)) } } for (const y of A) if (y.hrZones?.some(Boolean)) { any = true; y.hrZones.forEach((v, i) => (o[i] += v / 60)) } return any ? o : null }, [d.sessions, d.activities, x.day, max]) // eslint-disable-line react-hooks/exhaustive-deps
  const units = [...S.map(y => ({ id: y.id, name: y.name, at: y.startedAt, to: `/log/${y.id}`, sub: `${hms(y.duration)}${y.watch?.avgHr ? `, Ø ${num(y.watch.avgHr, 0)} bpm` : ''}`, v: y.exercises.reduce((n, q) => n + q.sets.filter(w => w.done && isWork(w)).length, 0) + pulseLoad(y.watch?.hr, max) })), ...A.map(y => ({ id: y.id, name: y.name, at: y.startedAt, to: `/aktivitaet/${y.id}`, sub: `${hms(y.moving ?? y.duration)}${y.avgHr ? `, Ø ${num(y.avgHr, 0)} bpm` : ''}`, v: cardio(y, max) }))].sort((a, b) => a.at - b.at)
  const n = SPAN[span]; const bars = useMemo(() => Array.from({ length: n }, (_, i) => addDays(x.day, i - n + 1)).map(k => ({ k: n === 7 ? fromKey(k).toLocaleDateString('de-DE', { weekday: 'short' }) : fromKey(k).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' }), label: fromKey(k).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }), n: scale(total(x.ix, k)) })), [x.ix, x.day, n])
  const kinds = [{ label: 'Muskeln', v: s.muscle }, { label: 'Herz und Kreislauf', v: s.cardio }, { label: 'Alltag', v: s.move }]; const all = kinds.reduce((a, b) => a + b.v, 0)
  return <Detail title="Belastung" v={num(s.score, 1)} label={loadWord(s) || 'Heute bis jetzt'} sub={s.target ? `Heute passend: ${num(s.target[0], 0)} bis ${num(s.target[1], 0)}` : undefined} onClose={onClose}><div className="mt-5"><Hair v={s.score} max={20} band={s.target} /></div>
    <div className="mt-6 -mx-1"><BarC data={bars} fmt={v => num(v, 1)} height={138} series={[{ key: 'n', name: 'Belastung', color: 'var(--accent)' }]} /></div><div className="mt-3"><SpanSeg v={span} set={setSpan} /></div>
    {all > 0 && <div className="mt-7"><Lines l={kinds.map(k => ({ ...k, text: `${num((k.v / all) * 100, 0)} %` }))} /></div>}
    {!!units.length && <Flat title="Heute">{units.map(u => <Row key={u.id} label={u.name} sub={u.sub} value={num(scale(u.v), 1)} chevron onClick={() => go(u.to)} />)}</Flat>}
    {z && <><p className="sub mt-7 mb-3">Pulszonen</p><ZoneLines z={z} /></>}
    <Info>Skala von 0 bis 20, aus Arbeitssätzen, Ausdauerzeit, Puls und Schritten über deinem üblichen Tag. Je höher die Zahl, desto mehr braucht der nächste Punkt. {s.target ? 'Der passende Bereich richtet sich nach deinem üblichen Trainingstag und deiner Regeneration.' : 'Einen passenden Bereich gibt es ab acht Trainingstagen in sechs Wochen.'}</Info></Detail>
}
