import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, SlidersHorizontal } from 'lucide-react'
import { useActive } from '../lib/active'
import { useData, type Data } from '../lib/data'
import { patchSettings } from '../lib/db'
import { basal, burnIndex, burnSeries, DAILY, dayBurn, energyCfg, lacks, personOf, round, type EnergyCfg } from '../lib/energy'
import { addDays, dateFull, dateLong, dayKey, num, plural } from '../lib/format'
import { BarC, type Range } from '../ui/charts'
import { Btn, Card, Empty, Header, IconBtn, NumRow, Page, PickRow, Row, Rows, Section, Seg, ToggleRow } from '../ui/kit'
import { go } from '../ui/store'
import { buckets } from './Analyse'

export const setEnergy = (d: Pick<Data, 'settings'>, p: Partial<EnergyCfg>) => patchSettings({ energy: { ...energyCfg(d.settings), ...p } })
const k = (v: number | null | undefined) => (v == null ? '–' : num(round(v), 0))
const SPANS = { woche: 7, monat: 30, jahr: 365 } as const
/** Kalorienverbrauch: Tag, Woche, Monat und Jahr */
export default function Burn({ page }: { page: string }) {
  const live = !!useActive(); const d = useData(); const c = energyCfg(d.settings); if (page === 'einstellungen') return <Setup />
  const t = page in SPANS ? (page as keyof typeof SPANS) : 'tag'
  return <Page docked={live}><Header title="Verbrauch" right={<button className="pill press" aria-label="Einstellungen" onClick={() => go('/verbrauch/einstellungen')}><SlidersHorizontal size={18} strokeWidth={1.5} /></button>} />
    {!c.on ? <Empty title="Kalorienverbrauch ist ausgeschaltet"><Btn sm className="mt-5" onClick={() => go('/verbrauch/einstellungen')}>Einstellungen öffnen</Btn></Empty> : <><Seg label="Zeitraum" value={t} set={v => go(`/verbrauch${v === 'tag' ? '' : `/${v}`}`, true)} options={[['tag', 'Tag'], ['woche', 'Woche'], ['monat', 'Monat'], ['jahr', 'Jahr']]} />{t === 'tag' ? <Day /> : <Span n={SPANS[t]} />}</>}</Page>
}
function Day() {
  const d = useData(); const today = dayKey(); const [day, setDay] = useState(today); const p = useMemo(() => personOf(d.settings, d.body, d.bodyWeight), [d.settings, d.body, d.bodyWeight]); const ix = useMemo(() => burnIndex(d), [d.sessions, d.activities, d.body]) // eslint-disable-line react-hooks/exhaustive-deps
  const b = dayBurn(day, ix, p); const miss = lacks(p); const rows: [string, number | null, string | undefined][] = [['Krafttraining', b.strength, undefined], ['Ausdauer', b.endurance, undefined], ['Alltag', b.daily, b.dailySrc ? DAILY[b.dailySrc] + (b.steps != null ? `, ${num(b.steps, 0)} Schritte` : '') : 'Nicht gemessen']]
  return <><div className="flex items-center justify-between mt-3"><IconBtn label="Tag zurück" onClick={() => setDay(addDays(day, -1))}><ChevronLeft size={20} strokeWidth={1.6} /></IconBtn><span className="text-[17px] font-medium tracking-[-.02em]">{day === today ? 'Heute' : dateLong(day)}</span><IconBtn label="Tag vor" disabled={day >= today} className="disabled:opacity-30" onClick={() => setDay(addDays(day, 1))}><ChevronRight size={20} strokeWidth={1.6} /></IconBtn></div>
    <div key={day} className="swap"><div className="mt-6 px-1"><div className="text-[60px] leading-none font-medium tracking-[-.06em]" data-testid="active">{k(b.active)}</div><p className="sub mt-2.5">Aktive Kalorien{day === today ? ' bis jetzt' : ''}, geschätzt</p></div>
      <Rows className="mt-7">{rows.map(([l, v, s]) => <Row key={l} label={l} sub={s} value={v == null ? '–' : `${k(v)} kcal`} />)}</Rows>
      <Rows className="mt-3"><Row label="Grundumsatz" sub={miss.length ? `Es fehlt: ${miss.join(', ')}` : day === today ? 'Bis jetzt' : undefined} value={b.rest == null ? undefined : `${k(b.rest)} kcal`} chevron={!!miss.length} onClick={miss.length ? () => go(miss.every(x => x !== 'Geburtsjahr') ? '/einstellungen/person' : '/verbrauch/einstellungen') : undefined} />{b.total != null && <Row label="Gesamt" sub="Mit Verdauung und ruhigem Sitzen" value={`${k(b.total)} kcal`} />}</Rows>
      {!!b.unknown && <p className="sub mt-3 px-1">{plural(b.unknown, 'Einheit fließt', 'Einheiten fließen')} nicht ein, weil dafür Angaben fehlen.</p>}
      <p className="sub mt-5 px-1 leading-relaxed">Schätzwerte aus festen Formeln. Der wahre Verbrauch kann um ein Viertel darüber oder darunter liegen.</p></div></>
}
function Span({ n }: { n: number }) {
  const d = useData(); const today = dayKey(); const p = useMemo(() => personOf(d.settings, d.body, d.bodyWeight), [d.settings, d.body, d.bodyWeight]); const first = useMemo(() => [...d.sessions.map(s => dayKey(s.startedAt)), ...d.activities.map(a => a.day), ...d.body.filter(b => b.key === 'steps').map(b => b.date)].sort()[0] ?? today, [d.sessions, d.activities, d.body, today])
  const R = useMemo(() => { const from = addDays(today, 1 - n); const ix = burnIndex(d); const now = burnSeries(buckets({ from, to: today, prevFrom: '', prevTo: '', compare: false, all: false, label: '' } as Range, first), ix, p, today); const one = (a: string, z: string) => burnSeries([{ from: a, to: z, k: '', label: '' }], ix, p, today)[0]; const a = from < first ? first : from; const prevTo = addDays(from, -1); const prevFrom = addDays(from, -n); return { now, sum: one(a, today), prev: prevFrom >= first ? one(prevFrom, prevTo) : null } }, [d.sessions, d.activities, d.body, p, n, first, today]) // eslint-disable-line react-hooks/exhaustive-deps
  const act = (x: typeof R.sum) => (x.strength ?? 0) + (x.endurance ?? 0) + (x.daily ?? 0); if (!R.sum.days) return <div className="mt-5"><Empty title="Noch kein ganzer Tag">Der Durchschnitt beginnt mit dem ersten vollständigen Tag.</Empty></div>; const df = R.prev?.days ? Math.round(((act(R.sum) - act(R.prev)) / Math.max(1, act(R.prev))) * 100) : null
  return <><div className="mt-7 px-1"><div className="text-[60px] leading-none font-medium tracking-[-.06em]">{k(act(R.sum))}</div><p className="sub mt-2.5">Aktive Kalorien je Tag im Schnitt{df != null && Math.abs(df) >= 3 ? `, ${Math.abs(df)} % ${df > 0 ? 'mehr' : 'weniger'} als davor` : ''}</p></div>
    <Card className="mt-6 px-4 pt-4 pb-4"><BarC data={R.now.map(x => ({ k: x.k, label: x.from === x.to ? dateFull(x.from) : x.label, strength: x.strength, endurance: x.endurance, daily: x.daily }))} fmt={v => `${num(round(v), 0)} kcal`} series={[{ key: 'strength', name: 'Kraft', color: '#98a18a' }, { key: 'endurance', name: 'Ausdauer', color: '#c0ab83' }, { key: 'daily', name: 'Alltag', color: '#6f7d80' }]} /></Card>
    <Rows className="mt-3">{([['Krafttraining', R.sum.strength], ['Ausdauer', R.sum.endurance], ['Alltag', R.sum.daily], ['Gesamt', R.sum.total]] as [string, number | undefined][]).map(([l, v]) => <Row key={l} label={l} value={v == null ? '–' : `${k(v)} kcal am Tag`} />)}</Rows><p className="sub mt-3 px-1">Aus {plural(R.sum.days, 'Tag', 'Tagen')}. Der heutige Tag zählt erst, wenn er vorbei ist.</p></>
}
function Setup() {
  const d = useData(); const c = energyCfg(d.settings); const p = personOf(d.settings, d.body, d.bodyWeight); const up = (x: Partial<EnergyCfg>) => void setEnergy(d, x); const b = basal(p)
  return <Page><Header title="Kalorienverbrauch" /><Rows><ToggleRow label="Kalorienverbrauch" sub="Eine Schätzung, auch ohne Uhr oder Armband" on={c.on} set={on => up({ on })} />{c.on && <ToggleRow label="Während des Trainings zeigen" on={c.live} set={live => up({ live })} />}</Rows>
    {c.on && <><Section title="Für die Berechnung"><Rows><NumRow label="Geburtsjahr" mode="int" value={c.born} set={born => up({ born })} /><PickRow label="Formel für" sub="Der Grundumsatz unterscheidet sich" value={c.sex ?? 'x'} set={v => up({ sex: v === 'x' ? null : (v as 'f' | 'm') })} options={[['x', 'Keine Angabe'], ['f', 'Frauen'], ['m', 'Männer']]} /><PickRow label="Alltag ohne Training" sub="Zählt nur, wenn keine Schritte gemessen werden" value={String(c.pal)} set={v => up({ pal: +v })} options={[['1.4', 'Überwiegend sitzend'], ['1.6', 'Sitzen, Stehen und Gehen'], ['1.8', 'Überwiegend auf den Beinen'], ['2', 'Körperlich anstrengend']]} /><Row label="Größe und Gewicht" value={[p.cm && `${num(p.cm, 0)} cm`, p.kg && `${num(p.kg, 1)} kg`].filter(Boolean).join(', ') || 'Fehlt'} chevron onClick={() => go('/einstellungen/person')} /></Rows>{b && <p className="sub mt-3 px-1">Daraus ergibt sich ein Grundumsatz von rund {num(round(b), 0)} kcal am Tag.</p>}</Section>
      <Rows className="mt-6"><Row label="Tagesübersicht" chevron onClick={() => go('/verbrauch')} /></Rows></>}
    <Section title="So wird gerechnet"><div className="sub leading-relaxed px-1 grid gap-2.5 max-w-[62ch]"><p>Grundumsatz: Formel von Mifflin und St Jeor aus Größe, Gewicht und Alter.</p><p>Krafttraining: 3,5- bis 6-facher Ruheverbrauch nach dem Compendium of Physical Activities 2024, je nachdem, wie dicht deine Sätze liegen. Unterbrechungen über sechs Minuten zählen nicht. Gemessener Puls verfeinert die Schätzung innerhalb dieser Spanne.</p><p>Laufen, Gehen und Radfahren: aus Strecke, Höhenmetern oder Leistung. Werte deiner Uhr gehen vor.</p><p>Alltag: aus gemessenen Schritten, sonst aus deiner Angabe.</p><p>Aktive Kalorien enthalten nur, was über den Ruheverbrauch hinausgeht.</p></div></Section></Page>
}
