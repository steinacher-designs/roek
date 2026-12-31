import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { val } from '../lib/adapt'
import type { Data } from '../lib/data'
import { DAILY, burnIndex, dayBurn, energyCfg, lacks, personOf, round, type DayBurn } from '../lib/energy'
import { addDays, dateShort, fromKey, num } from '../lib/format'
import { flag } from '../lib/remote'
import type { Vital } from '../lib/usevital'
import { normals } from '../lib/vital'
import { BarC } from '../ui/charts'
import { Btn, Row, Sheet } from '../ui/kit'
import { go, useStore } from '../ui/store'
import { Curve, Hair, Lines } from '../ui/vital'
import { Detail, Flat, Info, Origin, Trend } from './parts'
import { band } from './store'
import { useDay } from './Today'

type Pulse = { date: string; pulse: (number | null)[] }
const bpm = (v: number) => `${num(v, 0)} bpm`; const ms = (v: number) => `${num(v, 0)} ms`; const count = (v: number) => num(v, 0); const min = (v: number) => `${num(v, 0)} min`
const WORD = { in: 'Wie üblich', low: 'Niedriger als üblich', high: 'Höher als üblich' }
/** Wert mit deinem üblichen Bereich. Ohne Messwert erscheint die Zeile nicht. */
function Usual({ x, k, label }: { x: Vital; k: string; label?: string }) { const n = useMemo(() => normals(x.ix, x.day).find(y => y.key === k), [x.ix, x.day, k]); if (!n || n.v == null) return null; return <div className="px-[18px] py-3.5"><div className="flex justify-between gap-3"><span>{label ?? n.label}</span><span className="text-[var(--ink-2)]">{n.fmt(n.v)}</span></div>{n.n >= 14 && <><div className="mt-2"><Hair v={n.v} min={Math.max(0, n.lo - (n.hi - n.lo))} max={n.hi + (n.hi - n.lo)} band={[n.lo, n.hi]} tone={n.state === 'low' || n.state === 'high' ? '#c0ab83' : undefined} /></div><p className="sub mt-1">{n.state ? `${WORD[n.state]}, meist` : 'Meist'} {n.fmt(n.lo)} bis {n.fmt(n.hi)}</p></>}</div> }

export function Heart({ onClose, live }: { onClose: () => void; live: number | null }) {
  const { x } = useDay(); const b = useStore(band); const rhr = val(x.ix, 'rhr', x.day)
  const last = useLiveQuery(async () => (await db.meta.where('id').startsWith('bandday:').toArray()).sort((p, q) => (p.id < q.id ? 1 : -1))[0], []); const day: Pulse | null = x.demo ? b.days.filter(q => q.pulse.some(Boolean)).slice(-1)[0] ?? null : last ? { date: last.id.slice(8), pulse: (last.value as Pulse).pulse } : null
  const odd = useMemo(() => normals(x.ix, x.day).filter(n => n.state === 'low' || n.state === 'high').length, [x.ix, x.day])
  return <Detail title="Herzfrequenz" v={live ?? (rhr == null ? '–' : num(rhr, 0))} label={live ? 'Schläge pro Minute, gerade eben' : rhr == null ? 'Heute noch nicht gemessen' : 'Ruhepuls heute'} onClose={onClose}>
    {day && day.pulse.filter(Boolean).length > 1 && <div className="mt-6"><Curve hr={day.pulse} label={`Puls am ${dateShort(day.date)}`} /><p className="sub mt-1">{dateShort(day.date)}, 0 bis 24 Uhr</p></div>}
    <Trend x={x} keys={[['rhr', 'Ruhepuls', bpm], ['hrv', 'HRV', ms], ['stress', 'Stress', count]]} />
    <Flat><Usual x={x} k="rhr" /><Usual x={x} k="hrv" /><Usual x={x} k="stress" /><Usual x={x} k="bb" /><Origin x={x} k="rhr" label="Ruhepuls ändern" unit="bpm" fmt={bpm} /></Flat>
    {odd >= 2 && <p className="sub leading-relaxed mt-4">Heute liegen {odd} Körperwerte außerhalb deines üblichen Bereichs. Das kann viele harmlose Gründe haben. Wenn du dich krank fühlst, schon dich und hol dir ärztlichen Rat.</p>}
    <Info>Dein üblicher Bereich entsteht aus deinen letzten 45 Tagen, ab 14 Werten. Lücken in der Linie bedeuten, dass nicht sicher gemessen wurde. Stress erscheint nur, wenn Garmin ihn liefert. Kein Medizinprodukt.</Info></Detail>
}
export function Steps({ onClose }: { onClose: () => void }) {
  const { x } = useDay(); const v = val(x.ix, 'steps', x.day)
  return <Detail title="Schritte" v={v == null ? '–' : num(v, 0)} label={v == null ? 'Heute noch nicht gemessen' : 'Heute bis jetzt'} onClose={onClose}><Trend x={x} keys={[['steps', 'Schritte', count], ['amin', 'Aktive Minuten', min]]} /><Flat><Usual x={x} k="amin" /><Origin x={x} k="steps" label="Schritte ändern" unit="" fmt={count} /></Flat></Detail>
}
/** Verbrauch von heute. null: ausgeschaltet, unvollständig oder Demodaten. */
export function useBurn(d: Data, x: Vital): DayBurn | null { const on = energyCfg(d.settings).on && flag('energy') && !x.demo; return useMemo(() => { if (!on) return null; const p = personOf(d.settings, d.body, d.bodyWeight); const b = dayBurn(x.day, burnIndex(d), p); return b.active || !lacks(p).length ? b : null }, [d, on, x.day]) }
export function Burned({ onClose, b }: { onClose: () => void; b: DayBurn | null }) {
  const { d, x } = useDay(); const on = energyCfg(d.settings).on
  const bars = useMemo(() => { if (!b) return []; const p = personOf(d.settings, d.body, d.bodyWeight); const l = Array.from({ length: 7 }, (_, i) => addDays(x.day, i - 6)); return burnIndexed(d, l, p) }, [d, b, x.day])
  if (!b) return <Sheet title="Verbrannte Kalorien" onClose={onClose} footer={x.demo ? undefined : <Btn className="w-full" onClick={() => go('/verbrauch/einstellungen')}>{on ? 'Angaben ergänzen' : 'Einschalten'}</Btn>}><p className="leading-relaxed">{x.demo ? 'Mit Demodaten wird kein Verbrauch gerechnet.' : on ? 'Für die Schätzung fehlen noch Angaben zu dir.' : 'RØK schätzt deinen Verbrauch aus Training und Alltag. Das geht auch ohne Armband.'}</p></Sheet>
  const kinds = [{ label: 'Krafttraining', v: b.strength }, { label: 'Ausdauer', v: b.endurance }, { label: 'Alltag', v: b.daily ?? 0 }].filter(k => k.v > 0)
  return <Detail title="Verbrannte Kalorien" v={num(round(b.active), 0)} label="Aktiv, heute bis jetzt" sub="Geschätzt" onClose={onClose}><div className="mt-6 -mx-1"><BarC data={bars} fmt={v => `${num(v, 0)} kcal`} height={138} series={[{ key: 'n', name: 'Aktiv', color: 'var(--accent)' }]} /></div>{!!kinds.length && <div className="mt-6"><Lines l={kinds.map(k => ({ ...k, text: `${num(round(k.v), 0)} kcal` }))} /></div>}
    <Flat>{b.total != null && <Row label="Mit Grundumsatz" sub={b.dailySrc ? `Alltag: ${DAILY[b.dailySrc][0].toLowerCase()}${DAILY[b.dailySrc].slice(1)}` : undefined} value={`${num(round(b.total), 0)} kcal`} />}<Row label="Woche, Monat und Jahr" chevron onClick={() => go('/verbrauch/woche')} /></Flat></Detail>
}
const burnIndexed = (d: Data, l: string[], p: ReturnType<typeof personOf>) => { const ix = burnIndex(d); return l.map(k => ({ k: fromKey(k).toLocaleDateString('de-DE', { weekday: 'short' }), label: fromKey(k).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }), n: round(dayBurn(k, ix, p).active) })) }
