import type { ReactNode } from 'react'
import { ROUTINES } from '../../src/data/moves'
import { TEMPLATES } from '../../src/data/templates'
import { Bars, csv, CsvBtn, Head, nf, Part, pct, range, RangePick, span, State, useApi, useMinute, useStore, Void } from './ui'
import { Explorer, Since, type Over } from './overview'
interface An { since: string | null; devices: number; features: [string, number, number][]; freq: Record<string, number>; started: number; done: number; abort: number; retention: Record<string, [number, number]>; funnel: number[]; heat: [number, number, number][]; dev: Record<string, Record<string, number>>; sport: Record<string, number>; length: Record<string, number>; templates: [string, number][] }
export const EVENT: Record<string, string> = { signup: 'Registrierung', onboarding: 'Einrichtung abgeschlossen', training_start: 'Training gestartet', training_done: 'Training beendet', training_abort: 'Training verworfen', template_used: 'Vorlage verwendet', scanner: 'Scanner', duo_on: 'DUO', battle_start: 'BATTLE', foryou_used: 'FOR YOU', recap_view: 'Rückblick', garmin_on: 'Garmin verbunden', strava_on: 'Strava verbunden', feedback_sent: 'Feedback gesendet' }
const DAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
const sorted = (o?: Record<string, number>) => Object.entries(o ?? {}).sort((a, b) => b[1] - a[1]) as [string, number][]
const sum = (o?: Record<string, number>) => Object.values(o ?? {}).reduce((a, b) => a + b, 0)
const None = ({ children = 'Keine Daten im gewählten Zeitraum.' }: { children?: ReactNode }) => <p className="sub">{children}</p>
function Heat({ rows }: { rows: [number, number, number][] }) {
  const max = Math.max(1, ...rows.map(r => r[2])); const v = (d: number, h: number) => rows.find(r => r[0] === d && r[1] === h)?.[2] ?? 0
  return <div className="wrap"><div className="min-w-[560px]" role="table" aria-label="Nutzung nach Wochentag und Stunde">{DAYS.map((n, i) => <div key={n} role="row" className="grid gap-[3px] mb-[3px] items-center" style={{ gridTemplateColumns: '30px repeat(24, minmax(0, 1fr))' }}><span role="rowheader" className="sub">{n}</span>{Array.from({ length: 24 }, (_, h) => { const x = v(i + 1, h); return <span key={h} role="cell" title={`${n}, ${h} bis ${h + 1} Uhr: ${x}`} aria-label={`${h} Uhr: ${x}`} className="h-6 rounded-[3px]" style={{ background: x ? `rgba(152,161,138,${0.18 + 0.82 * (x / max)})` : 'rgba(233,232,225,.04)' }} /> })}</div>)}<div className="grid gap-[3px] sub" style={{ gridTemplateColumns: '30px repeat(24, minmax(0, 1fr))' }}><span />{Array.from({ length: 24 }, (_, h) => <span key={h} className="text-center">{h % 3 ? '' : h}</span>)}</div></div></div>
}
export function Analytics() {
  const r = useStore(range); useMinute(); const { data: d, err, load } = useApi<An>('analytics', span(r)); const f = d?.funnel ?? []
  const F: [string, number][] = [['App geöffnet', f[0]], ['Einrichtung abgeschlossen', f[1]], ['Erstes Training gestartet', f[2]], ['Erstes Training beendet', f[3]]]
  return <><Head title="Analysen" sub="Freiwillige Nutzungsstatistik. Gezählt werden feste Ereignisse, keine Trainingsinhalte."><RangePick /></Head>{!d ? <State err={err} load={load} /> : !d.since ? <Void>Noch hat kein Gerät die Nutzungsstatistik erlaubt. In der App lässt sie sich unter Profil, Datenschutz einschalten. Ab dann erscheinen hier echte Werte, rückwirkend gibt es keine.</Void> : <>
    <div className="grid lg:grid-cols-2 gap-x-14 gap-y-12">
      <Part title="Beliebte Funktionen" sub={`Anteil der ${nf(d.devices)} aktiven Geräte`} action={<CsvBtn onClick={() => csv('funktionen', [['Funktion', 'Aufrufe', 'Geräte'], ...d.features.map(x => [EVENT[x[0]] ?? x[0], x[1], x[2]])])} />}>{d.features.length ? <Bars rows={d.features.map(x => [EVENT[x[0]] ?? x[0], x[2]])} total={d.devices} /> : <None />}</Part>
      <Part title="Weg der neuen Geräte" sub="Erste Öffnung im gewählten Zeitraum">{f[0] ? <><Bars rows={F} total={f[0]} /><p className="sub mt-4">{nf(f[4])} davon haben ein Konto angelegt. RØK funktioniert auch ohne.</p></> : <None />}</Part>
      <Part title="Wiederkehr" sub="Über die gesamte Zeit, nur Geräte, die alt genug sind"><Bars rows={(['1', '7', '30'] as const).map((k): [string, number, string] => { const [n, b] = d.retention[k] ?? [0, 0]; return [k === '1' ? 'Am nächsten Tag' : k === '7' ? 'In der zweiten Woche' : 'Nach 30 Tagen, innerhalb von zwei Wochen', b, n ? pct(b, n) : 'offen'] })} /><p className="sub mt-4">{(['1', '7', '30'] as const).map(k => `${k} ${k === '1' ? 'Tag' : 'Tage'}: ${nf(d.retention[k]?.[0] ?? 0)} Geräte betrachtet`).join(', ')}.</p></Part>
      <Part title="Nutzungshäufigkeit" sub="Tage mit Nutzung je Gerät">{sum(d.freq) ? <Bars rows={['1', '2-3', '4-7', '8-15', '16+'].map(k => [k === '1' ? 'Ein Tag' : k === '16+' ? '16 Tage und mehr' : `${k.replace('-', ' bis ')} Tage`, d.freq[k] ?? 0])} total={sum(d.freq)} /> : <None />}</Part>
    </div>
    <Part title="Nutzung nach Uhrzeit" sub="App-Starts und Trainingsstarts, Ortszeit des Geräts" className="mt-12">{d.heat.length ? <Heat rows={d.heat} /> : <None />}</Part>
    <div className="grid sm:grid-cols-2 xl:grid-cols-5 gap-x-10 gap-y-10 mt-12">{([['dev', 'Geräte', { phone: 'Telefon', tablet: 'Tablet', desktop: 'Computer' }], ['os', 'System', {}], ['browser', 'Browser', {}], ['pwa', 'Installation', { App: 'Installiert', Browser: 'Im Browser' }], ['v', 'Version', {}]] as [string, string, Record<string, string>][]).map(([k, t, l]) => <Part key={k} title={t}>{sum(d.dev[k]) ? <Bars rows={sorted(d.dev[k]).slice(0, 8).map(([a, n]) => [l[a] ?? a, n])} total={sum(d.dev[k])} /> : <None />}</Part>)}</div>
  </>}</>
}
const names = new Map([...TEMPLATES, ...ROUTINES].map(t => [t.id, t.name]))
export function Trainings() {
  const r = useStore(range); useMinute(); const p = span(r); const a = useApi<An>('analytics', p); const o = useApi<Over>('overview', p); const d = a.data; const S: Record<string, string> = { strength: 'Kraft', run: 'Laufen', ride: 'Radfahren', other: 'Anderes' }
  return <><Head title="Trainings" sub="Anzahl, Dauer und Abbrüche. Übungen, Gewichte und Notizen einzelner Personen sind hier nie sichtbar."><RangePick /></Head>{!d || !o.data ? <State err={a.err || o.err} load={() => { void a.load(); void o.load() }} /> : <>
    <Explorer d={o.data} keys={['done', 'dur']} compare /><Since t={d.since} />
    <div className="grid md:grid-cols-2 gap-x-14 gap-y-12 mt-12">
      <Part title="Verlauf der Trainings" sub={d.done + d.abort ? `${pct(d.abort, d.done + d.abort)} verworfen` : undefined}>{d.started || d.done || d.abort ? <Bars rows={[['Gestartet', d.started], ['Beendet', d.done], ['Verworfen', d.abort]]} /> : <None />}</Part>
      <Part title="Sportart">{sum(d.sport) ? <Bars rows={sorted(d.sport).map(([k, n]) => [S[k] ?? k, n])} total={sum(d.sport)} /> : <None />}</Part>
      <Part title="Dauer">{sum(d.length) ? <Bars rows={['0-29', '30-44', '45-59', '60-89', '90+'].map(k => [k === '90+' ? 'Ab 90 Minuten' : k === '0-29' ? 'Unter 30 Minuten' : `${k.replace('-', ' bis ')} Minuten`, d.length[k] ?? 0])} total={sum(d.length)} /> : <None />}</Part>
      <Part title="Meistverwendete Vorlagen" sub="Eigene Vorlagen zählen gesammelt, ohne Namen" action={d.templates.length > 0 && <CsvBtn onClick={() => csv('vorlagen', [['Vorlage', 'Verwendet'], ...d.templates.map(t => [t[0] === 'own' ? 'Eigene Vorlagen' : names.get(t[0]) ?? t[0], t[1]])])} />}>{d.templates.length ? <Bars rows={d.templates.map(([k, n]) => [k === 'own' ? 'Eigene Vorlagen' : names.get(k) ?? k, n])} /> : <None />}</Part>
    </div></>}</>
}
