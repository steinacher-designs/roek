import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { series } from '../lib/adapt'
import { db } from '../lib/db'
import { addDays, dateShort } from '../lib/format'
import { allOf, correct, NAMES } from '../lib/sources'
import { normals, type Normal } from '../lib/vital'
import { LineC } from '../ui/charts'
import { Btn, Card, NumRow, Row, Rows, Section, Sheet } from '../ui/kit'
import { useStore } from '../ui/store'
import { Curve, Hair } from '../ui/vital'
import { points, SPAN, SpanSeg, type Span } from './Recovery'
import { band } from './store'
import { Frame, Hero, useDay } from './Today'

type Pulse = { date: string; pulse: (number | null)[] }
const WORD = { in: 'Im üblichen Bereich', low: 'Unter deinem üblichen Bereich', high: 'Über deinem üblichen Bereich' }
/** Körperwerte mit persönlichem Normalbereich. Gezeigt wird nur, was eine Quelle wirklich geliefert hat. */
export function Values() {
  const { d, x } = useDay(); const b = useStore(band); const [sel, setSel] = useState<string | null>(null); const l = useMemo(() => normals(x.ix, x.day), [x.ix, x.day]); const cur = l.find(n => n.key === sel); const live = b.phase === 'on' && b.pulse && Date.now() - b.pulse.at < 6e4 ? b.pulse.v : null
  const last = useLiveQuery(async () => (await db.meta.where('id').startsWith('bandday:').toArray()).sort((p, q) => (p.id < q.id ? 1 : -1))[0], []); const day: Pulse | null = x.demo ? b.days.filter(q => q.pulse.some(Boolean)).slice(-1)[0] ?? null : last ? { date: last.id.slice(8), pulse: (last.value as Pulse).pulse } : null
  const srcOf = (k: string, at: string | null) => (x.demo ? 'Demodaten' : at ? NAMES[d.body.find(q => q.id === `${k}:${at}`)?.src ?? ''] ?? null : null); const odd = l.filter(n => n.state === 'low' || n.state === 'high')
  return <Frame title="Körperwerte" demo={x.demo}>
    {live && <Hero v={live} label="Puls jetzt" sub="Schläge pro Minute, vom Armband" />}
    {!l.length && !day && !live ? <p className="mt-4 px-1 leading-relaxed text-[var(--ink-2)]">Noch keine Messwerte. Nach dem ersten Abgleich mit dem Armband, Garmin oder Apple Health stehen sie hier.</p> : <>
      {!!l.length && <Card className={`rows ${live ? 'mt-7' : 'mt-1'}`}>{l.map(n => <button key={n.key} className="press w-full text-left px-[18px] py-3.5 block" onClick={() => setSel(n.key)}><span className="flex justify-between items-baseline gap-3"><span>{n.label}</span><span className="text-[21px] tracking-[-.03em]">{n.v == null ? '–' : n.fmt(n.v)}</span></span><span className="block mt-2.5"><Hair v={n.n >= 14 || n.v != null ? n.v : null} min={Math.max(0, n.lo - (n.hi - n.lo))} max={n.hi + (n.hi - n.lo)} band={n.n >= 14 ? [n.lo, n.hi] : null} tone={n.state === 'low' || n.state === 'high' ? '#c0ab83' : undefined} /></span><span className="sub flex justify-between gap-3 mt-1.5"><span>{n.state ? WORD[n.state] : n.v == null ? 'Heute nicht gemessen' : n.n < 14 ? `Bereich ab 14 Werten, bisher ${n.n}` : 'Heute bis jetzt'}</span><span>{srcOf(n.key, n.day)}</span></span></button>)}</Card>}
      {odd.length >= 2 && <p className="mt-4 px-1 leading-relaxed text-[15px]">{odd.length} Werte liegen heute außerhalb dessen, was für dich üblich ist. Das kann viele harmlose Gründe haben. Wenn du dich krank fühlst, schon dich und hol dir ärztlichen Rat.</p>}
      {day && day.pulse.some(Boolean) && <Section title="Pulsverlauf"><Card className="px-[18px] pt-4 pb-3.5"><Curve hr={day.pulse} label={`Puls am ${dateShort(day.date)}`} /></Card><p className="sub mt-2 px-1">{dateShort(day.date)} von 0 bis 24 Uhr, Durchschnitt je Stunde. Lücken bedeuten, dass nicht sicher gemessen werden konnte.</p></Section>}</>}
    <p className="sub mt-6 px-1 leading-relaxed">Dein üblicher Bereich entsteht aus deinen letzten 45 Tagen. Stress, Blutsauerstoff und Hauttemperatur kann das Armband nicht verlässlich messen. Stress erscheint, wenn Garmin ihn liefert. Das Armband ist kein Medizinprodukt.</p>
    {cur && <Detail n={cur} x={x} onClose={() => setSel(null)} />}</Frame>
}
const UNIT: Record<string, string> = { rhr: 'bpm', hrv: 'ms', sleep: 'h', steps: '', amin: 'min' }
function Detail({ n, x, onClose }: { n: Normal; x: ReturnType<typeof useDay>['x']; onClose: () => void }) {
  const [span, setSpan] = useState<Span>('30'); const { d } = useDay(); const at = n.day ?? x.day; const e = d.body.find(q => q.id === `${n.key}:${at}`); const all = Object.entries(allOf(e)); const l = points(series(x.ix, n.key, addDays(x.day, 1 - SPAN[span]), x.day, x.cfg, x.k))
  return <Sheet title={n.label} sub={n.n >= 14 ? `Üblich: ${n.fmt(n.lo)} bis ${n.fmt(n.hi)}` : undefined} onClose={onClose}>{l.length > 1 ? <LineC data={l} fmt={n.fmt} height={180} /> : <p className="sub py-3">Noch zu wenig Werte für einen Verlauf.</p>}<div className="-mt-4"><SpanSeg v={span} set={setSpan} /></div>
    {!x.demo && <><Rows className="mt-5">{all.map(([s, v]) => <Row key={s} label={NAMES[s] ?? s} sub={s === e?.src && all.length > 1 ? 'Dieser Wert zählt' : undefined} value={n.fmt(v!)} />)}{n.key in UNIT && <NumRow label={n.day === x.day || !n.day ? 'Für heute korrigieren' : `${dateShort(at)} korrigieren`} unit={UNIT[n.key]} step={n.key === 'sleep' ? 0.25 : 1} mode={n.key === 'sleep' ? undefined : 'int'} value={e?.src === 'own' ? e.value : null} set={v => void correct(n.key, at, v)} />}</Rows>{e?.src === 'own' && <Btn kind="soft" className="w-full mt-3" onClick={() => void correct(n.key, at, null)}>Korrektur zurücknehmen</Btn>}</>}</Sheet>
}
