import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { series } from '../lib/adapt'
import { addDays, hm, num } from '../lib/format'
import { correct, NAMES } from '../lib/sources'
import { bedtime, clockOf, debt, night, regularity, sleepNeed, sleepScore } from '../lib/vital'
import { LineC } from '../ui/charts'
import { Btn, Card, NumRow, PickRow, Row, Rows, Section, Sheet } from '../ui/kit'
import { go, toast, useStore } from '../ui/store'
import { Hair, hours } from '../ui/vital'
import { points, SPAN, SpanSeg, type Span } from './Recovery'
import { alarmFor, band, type BandState } from './store'
import { Frame, Hero, setVital, useDay } from './Today'

type DayMeta = { from: string | null; to: string | null; nap?: { from: string; to: string; h: number } | null }
/** Mögliches Nickerchen vom Armband für heute oder gestern, noch nicht beantwortet */
function useNap(day: string, b: BandState, demo: boolean) { const m = useLiveQuery(async () => (await db.meta.get(`bandday:${day}`))?.value as DayMeta | undefined, [day]); return demo ? b.days.find(x => x.date === day)?.nap ?? null : m?.nap ?? null }
export function Sleep() {
  const { d, x } = useDay(); const b = useStore(band); const [span, setSpan] = useState<Span>('30'); const [edit, setEdit] = useState(false); const { ix, day, v } = x; const n = night(ix, day); const sc = sleepScore(ix, day, v); const need = sleepNeed(ix, day, v); const dbt = debt(ix, day, need.base); const reg = regularity(ix, day); const bed = bedtime(ix, day, v, alarmFor(addDays(day, 1))); const nap = useNap(day, b, x.demo); const entry = d.body.find(y => y.id === `sleep:${day}`); const own = ix.by.get('c:sleep')?.has(day)
  const l = useMemo(() => points(series(ix, 'sleep', addDays(day, 1 - SPAN[span]), day, x.cfg, x.k)), [ix, day, span, x.cfg, x.k]); const napSet = ix.by.get('nap')?.has(day); const src = x.demo ? 'Demodaten' : own ? 'Aus deinem Check-in' : entry?.src ? NAMES[entry.src] : null
  const why = [need.load >= 0.1 && `${num(need.load * 60, 0)} min für die Belastung`, need.debt >= 0.1 && `${num(need.debt * 60, 0)} min zum Aufholen`, need.nap > 0 && `${num(need.nap * 60, 0)} min weniger wegen des Nickerchens`].filter(Boolean).join(', ')
  return <Frame title="Schlaf" demo={x.demo}><Hero v={n ? hm(n.h * 3600) : '–'} label={sc ? `Wertung ${sc.score} von 100` : 'Letzte Nacht nicht gemessen'} sub={n?.bed != null && n.wake != null ? `Eingeschlafen um ${clockOf(n.bed)}, aufgewacht um ${clockOf(n.wake)}` : n ? undefined : 'Eine fehlende Nacht zählt nirgends als schlechter Schlaf.'}>{sc && <Hair v={sc.score} max={100} band={[80, 100]} />}</Hero>
    {sc && <Rows className="mt-6">{sc.parts.map(p => <div key={p.label} className="px-[18px] py-3"><div className="flex justify-between gap-3"><span>{p.label}</span><span className="sub">{p.text}</span></div><div className="mt-2"><Hair v={p.v} max={100} /></div></div>)}</Rows>}
    {!x.demo && <Rows className="mt-3"><Row label="Schlafdauer ändern" sub={src ? `Quelle: ${src}` : 'Selbst eintragen'} chevron onClick={() => setEdit(true)} /></Rows>}
    {nap && !napSet && <Card className="px-[18px] py-4 mt-3"><p>Nickerchen von {nap.from} bis {nap.to}?</p>{x.demo ? <p className="sub mt-1">Demodaten</p> : <div className="grid grid-cols-2 gap-2 mt-3"><Btn sm kind="soft" onClick={() => void correct('nap', day, 0)}>Nein</Btn><Btn sm onClick={() => void correct('nap', day, nap.h).then(() => toast('Zählt zum Schlaf von heute'))}>Ja</Btn></div>}</Card>}
    <Section title="Heute Abend"><Rows>{bed ? <Row label={`Schlafen ab ${clockOf(bed.at)}`} sub={`Aufstehen um ${clockOf(bed.wake)}, ${bed.from === 'own' ? 'von dir festgelegt' : bed.from === 'alarm' ? 'laut Wecker' : 'wie üblich'}. 15 Minuten zum Einschlafen sind eingerechnet.`} /> : <Row label="Schlafenszeit" sub="Trag dazu deine Aufstehzeit ein" />}<Row label="Schlafbedarf" sub={why || 'Dein Grundbedarf'} value={hours(need.total)} />
      {v.wake ? <div className="row"><label className="flex-1" htmlFor="wake">Aufstehen um</label><button className="link !min-h-0" onClick={() => void setVital(d, { wake: null })}>Automatisch</button><input id="wake" type="time" className="bg-transparent text-right" value={v.wake} onChange={e => e.target.value && void setVital(d, { wake: e.target.value })} /></div> : <Row label="Aufstehen um" value={bed ? 'Automatisch' : 'Festlegen'} chevron onClick={() => void setVital(d, { wake: bed ? clockOf(Math.round(bed.wake / 5) * 5) : '07:00' })} />}
      <PickRow label="Grundbedarf" sub="Erwachsenen werden sieben Stunden oder mehr empfohlen" value={String(v.need ?? 8)} set={q => void setVital(d, { need: +q })} options={['6.5', '7', '7.5', '8', '8.5', '9', '9.5'].map(q => [q, hours(+q)] as [string, string])} />
      {b.phase === 'on' && <Row label="Wecker am Armband" sub={b.cfg?.al ? `${b.cfg.al}${b.cfg.aw ? `, bis zu ${b.cfg.aw} min früher` : ''}` : 'Aus'} chevron onClick={() => go('/band/geraet')} />}</Rows></Section>
    <Section title="Längerfristig"><Rows><Row label="Schlafdefizit" sub="Aus den letzten sieben Nächten" value={dbt == null ? 'Ab 4 Nächten' : dbt < 0.25 ? 'Keines' : hours(dbt)} /><Row label="Regelmäßigkeit" sub="Wie ähnlich deine Zeiten sind" value={reg == null ? 'Ab 5 Nächten' : `${reg} von 100`} /></Rows><SpanSeg v={span} set={setSpan} />{l.length > 1 ? <Card className="px-4 pt-3 pb-3 mt-3"><LineC data={l} fmt={hours} height={180} /></Card> : <p className="sub mt-4 px-1">Noch zu wenig Nächte in diesem Zeitraum.</p>}</Section>
    <p className="sub mt-6 px-1 leading-relaxed">Schlafphasen zeigt RØK nicht an, weil dieses Armband sie nicht verlässlich unterscheiden kann. Dauer und Zeiten sind Schätzwerte aus Bewegung und Puls.</p>
    {edit && <Sheet title="Schlafdauer" sub="Letzte Nacht" onClose={() => setEdit(false)}><Rows><NumRow label="Stunden" unit="h" step={0.25} value={entry ? Math.round(entry.value * 100) / 100 : null} set={q => void correct('sleep', day, q)} /></Rows>{entry?.src === 'own' && <Btn kind="soft" className="w-full mt-3" onClick={() => void correct('sleep', day, null).then(() => setEdit(false))}>Korrektur zurücknehmen</Btn>}</Sheet>}</Frame>
}
