import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { addDays, hm, num } from '../lib/format'
import { correct } from '../lib/sources'
import { bedtime, clockOf, debt, night, regularity, sleepNeed, sleepScore } from '../lib/vital'
import { Btn, PickRow, Row } from '../ui/kit'
import { toast, useStore } from '../ui/store'
import { Hair, hours, Lines } from '../ui/vital'
import { Detail, Flat, Info, Origin, Trend } from './parts'
import { alarmFor, band, type BandState } from './store'
import { setVital, useDay } from './Today'

type DayMeta = { from: string | null; to: string | null; nap?: { from: string; to: string; h: number } | null }
/** Mögliches Nickerchen vom Armband für heute oder gestern, noch nicht beantwortet */
function useNap(day: string, b: BandState, demo: boolean) { const m = useLiveQuery(async () => (await db.meta.get(`bandday:${day}`))?.value as DayMeta | undefined, [day]); return demo ? b.days.find(x => x.date === day)?.nap ?? null : m?.nap ?? null }
export const sleepWord = (n: number) => (n >= 80 ? 'Gut' : n >= 60 ? 'Mäßig' : 'Wenig erholsam')
export function Sleep({ onClose }: { onClose: () => void }) {
  const { d, x } = useDay(); const b = useStore(band); const { ix, day, v } = x; const n = night(ix, day); const sc = sleepScore(ix, day, v); const need = sleepNeed(ix, day, v); const dbt = debt(ix, day, need.base); const reg = regularity(ix, day); const bed = bedtime(ix, day, v, alarmFor(addDays(day, 1))); const nap = useNap(day, b, x.demo)
  const napSet = ix.by.get('nap')?.has(day)
  const why = [need.load >= 0.1 && `${num(need.load * 60, 0)} min für die Belastung`, need.debt >= 0.1 && `${num(need.debt * 60, 0)} min zum Aufholen`, need.nap > 0 && `${num(need.nap * 60, 0)} min weniger wegen des Nickerchens`].filter(Boolean).join(', ')
  return <Detail title="Schlaf" v={n ? hm(n.h * 3600) : '–'} label={sc ? `${sleepWord(sc.score)}, ${sc.score} von 100` : 'Letzte Nacht nicht gemessen'} sub={n?.bed != null && n.wake != null ? `${clockOf(n.bed)} bis ${clockOf(n.wake)}` : undefined} onClose={onClose}>{sc && <div className="mt-5"><Hair v={sc.score} max={100} band={[80, 100]} /></div>}
    {nap && !napSet && <div className="mt-6 flex items-center gap-2"><p className="flex-1 leading-snug">Nickerchen von {nap.from} bis {nap.to}?</p>{x.demo ? <span className="sub">Demodaten</span> : <><Btn sm kind="soft" onClick={() => void correct('nap', day, 0)}>Nein</Btn><Btn sm onClick={() => void correct('nap', day, nap.h).then(() => toast('Zählt zum Schlaf von heute'))}>Ja</Btn></>}</div>}
    <Trend x={x} keys={[['sleep', 'Schlaf', hours]]} />
    {sc && <div className="mt-7"><Lines l={sc.parts.map(p => ({ label: p.label, v: p.v, text: p.text }))} max={100} /></div>}
    <Flat title="Heute Abend"><Row label={bed ? `Schlafen ab ${clockOf(bed.at)}` : 'Schlafenszeit'} sub={bed ? `Für ${hours(need.total)}${why ? `, davon ${why}` : ''}` : 'Braucht deine Aufstehzeit'} />
      {v.wake ? <div className="row"><label className="flex-1" htmlFor="wake">Aufstehen um</label><button className="link !min-h-0" onClick={() => void setVital(d, { wake: null })}>Automatisch</button><input id="wake" type="time" className="bg-transparent text-right" value={v.wake} onChange={e => e.target.value && void setVital(d, { wake: e.target.value })} /></div> : <Row label="Aufstehen um" value={bed ? clockOf(bed.wake) : 'Festlegen'} chevron onClick={() => void setVital(d, { wake: bed ? clockOf(Math.round(bed.wake / 5) * 5) : '07:00' })} />}
      <PickRow label="Schlafbedarf" value={String(v.need ?? 8)} set={q => void setVital(d, { need: +q })} options={['6.5', '7', '7.5', '8', '8.5', '9', '9.5'].map(q => [q, hours(+q)] as [string, string])} /></Flat>
    <Flat title="Längerfristig"><Row label="Schlafdefizit" value={dbt == null ? '–' : dbt < 0.25 ? 'Keines' : hours(dbt)} /><Row label="Regelmäßigkeit" value={reg == null ? '–' : `${reg} von 100`} /><Origin x={x} k="sleep" label="Letzte Nacht ändern" unit="h" step={0.25} fmt={hours} /></Flat>
    <Info>Dauer und Zeiten sind Schätzwerte aus Bewegung und Puls. Das Defizit zählt die letzten sieben Nächte, die Regelmäßigkeit die letzten 14. Eine fehlende Nacht zählt nie als schlechter Schlaf. Erwachsenen werden sieben Stunden oder mehr empfohlen, 15 Minuten zum Einschlafen sind eingerechnet. Schlafphasen kann das Armband nicht verlässlich unterscheiden.</Info></Detail>
}
