import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useActive } from '../lib/active'
import { isWork } from '../lib/calc'
import { may } from '../lib/consent'
import { useData } from '../lib/data'
import { db } from '../lib/db'
import { addDays, dateShort, dayKey, fromKey, hm, num, plural, weekStart } from '../lib/format'
import { adaptOn } from '../lib/adaptday'
import { BarC, LineC } from '../ui/charts'
import { need } from '../ui/consent'
import { Btn, Card, Empty, Header, Page, Row, Rows, Section, Seg } from '../ui/kit'
import { back, go, useStore } from '../ui/store'
import { Demo } from './index'
import { band } from './store'

const SPAN = { '7': 7, '30': 30, '90': 91 } as const; const mean = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null)
/** Aktivität, Schlaf, Puls und Belastung. Gezeigt wird nur, was gemessen wurde. */
export function Values() {
  const d = useData(); const b = useStore(band); const demo = b.demo && b.phase === 'on'; const live = !!useActive(); const [span, setSpan] = useState<keyof typeof SPAN>('7'); const n = SPAN[span]; const today = dayKey(); const from = addDays(today, 1 - n)
  const last = useLiveQuery(async () => (await db.meta.where('id').startsWith('bandday:').toArray()).sort((x, y) => (x.id < y.id ? 1 : -1))[0], [])
  const all = useMemo(() => (demo ? b.days.flatMap(x => (['steps', 'sleep', 'rhr'] as const).flatMap(key => (x[key] == null ? [] : [{ key, date: x.date, value: x[key]! }]))) : d.body.filter(x => x.key === 'steps' || x.key === 'sleep' || x.key === 'rhr')), [demo, b.days, d.body])
  const inR = (key: string, a = from, z = today) => all.filter(x => x.key === key && x.date >= a && x.date <= z); const now = { steps: inR('steps'), sleep: inR('sleep'), rhr: inR('rhr') }; const pf = addDays(from, -n); const pt = addDays(from, -1)
  const day = demo ? b.days.filter(x => x.pulse.some(Boolean)).slice(-1)[0] : last ? { date: last.id.slice(8), ...(last.value as { pulse: (number | null)[]; from: string | null; to: string | null }) } : null
  const load = useMemo(() => { const m = new Map<string, { k: string; label: string; n: number }>(); for (let i = 0; i < n; i++) { const x = addDays(from, i); const g = n === 7 ? x : weekStart(x); if (!m.has(g)) m.set(g, { k: n === 7 ? fromKey(x).toLocaleDateString('de-DE', { weekday: 'short' }) : dateShort(g), label: n === 7 ? dateShort(x) : `Woche ab ${dateShort(g)}`, n: 0 }) } for (const s of d.sessions) { const x = dayKey(s.startedAt); if (x < from || x > today) continue; const o = m.get(n === 7 ? x : weekStart(x)); if (o) o.n += s.exercises.reduce((k, e) => k + e.sets.filter(y => y.done && isWork(y)).length, 0) } return [...m.values()] }, [d.sessions, from, n, today])
  const cmp = (k: 'steps' | 'sleep' | 'rhr', fmt: (v: number) => string) => { const a = mean(now[k].map(x => x.value)); const p = inR(k, pf, pt); const q = p.length >= Math.min(4, n / 2) ? mean(p.map(x => x.value)) : null; return a == null ? null : <p className="sub mt-2 px-1">Im Schnitt {fmt(a)}{q != null ? `, davor ${fmt(q)}` : ''}. {plural(now[k].length, 'Tag', 'Tage')} mit Messwerten.</p> }
  const pts = (l: { date: string; value: number }[]) => l.map(x => ({ x: fromKey(x.date).getTime(), y: Math.round(x.value * 100) / 100 })).sort((x, y) => x.x - y.x); const one = (l: { value: number }[], fmt: (v: number) => string, data: { x: number; y: number }[], h = 180) => (l.length > 1 ? <LineC data={data} fmt={fmt} height={h} /> : <p className="py-5 text-center">{fmt(l[0].value)}</p>)
  const steps = (v: number) => num(v, 0); const sleep = (v: number) => `${hm(v * 3600)} h`; const bpm = (v: number) => `${num(v, 0)} bpm`; const any = all.length > 0 || !!day
  if (!demo && !may('health')) return <Page docked={live}><Header title="Werte" onBack={() => back('/band')} /><Empty title="Noch keine Einwilligung"><p>Schlaf, Puls und Schritte sind Gesundheitswerte. RØK übernimmt sie nur, wenn du zustimmst.</p><Btn sm className="mt-5" onClick={() => void need('health')}>Ansehen</Btn></Empty></Page>
  return <Page docked={live}><Header title="Werte" onBack={() => back('/band')} right={demo ? <Demo /> : undefined} />
    {!any ? <Empty title="Noch keine Messwerte"><p>Nach dem ersten Abgleich mit dem Armband stehen hier Schritte, Schlaf und Puls.</p></Empty> : <>
      <Seg label="Zeitraum" value={span} set={setSpan} options={[['7', 'Woche'], ['30', 'Monat'], ['90', '3 Monate']]} />
      {!!now.steps.length && <Section title="Schritte"><Card className="px-4 pt-3 pb-3">{n === 7 ? <BarC data={now.steps.sort((x, y) => (x.date < y.date ? -1 : 1)).map(x => ({ k: fromKey(x.date).toLocaleDateString('de-DE', { weekday: 'short' }), label: dateShort(x.date), n: x.value }))} fmt={steps} series={[{ key: 'n', name: 'Schritte', color: 'var(--accent)' }]} /> : one(now.steps, steps, pts(now.steps))}</Card>{cmp('steps', steps)}</Section>}
      {!!now.sleep.length && <Section title="Schlafdauer"><Card className="px-4 pt-3 pb-3">{one(now.sleep, sleep, pts(now.sleep))}</Card>{cmp('sleep', sleep)}</Section>}
      {!!now.rhr.length && <Section title="Ruhepuls"><Card className="px-4 pt-3 pb-3">{one(now.rhr, bpm, pts(now.rhr))}</Card>{cmp('rhr', bpm)}</Section>}
      {day && <Section title="Pulsverlauf"><Card className="px-4 pt-3 pb-3"><BarC height={160} data={day.pulse.map((p, h) => ({ k: String(h), label: `${h} bis ${h + 1} Uhr`, n: p ?? undefined }))} fmt={bpm} series={[{ key: 'n', name: 'Puls', color: '#c08066' }]} /></Card><p className="sub mt-2 px-1">{dateShort(day.date)}, Durchschnitt je Stunde.{day.from ? ` Schlaf von ${day.from} bis ${day.to}.` : ''} Lücken bedeuten, dass nicht sicher gemessen werden konnte.</p></Section>}</>}
    {load.some(x => x.n) && <Section title="Trainingsbelastung"><Card className="px-4 pt-3 pb-3"><BarC height={150} data={load} fmt={v => plural(v, 'Arbeitssatz', 'Arbeitssätze')} series={[{ key: 'n', name: 'Arbeitssätze', color: 'var(--accent)' }]} /></Card><p className="sub mt-2 px-1">Arbeitssätze aus deinem Trainingsbuch.</p></Section>}
    <Section title="Regeneration"><Rows><Row label="Bereitschaft in ADAPT" sub={adaptOn(d.settings) ? 'Aus Schlaf, Ruhepuls, Belastung und deinen Angaben' : 'ADAPT ist ausgeschaltet'} chevron onClick={() => go(adaptOn(d.settings) ? '/adapt' : '/adapt/einstellungen')} /></Rows><p className="sub mt-2 px-1 leading-relaxed">ADAPT zeigt zu jeder Einschätzung, welche Werte eingeflossen sind und welche fehlen.{demo ? ' Demodaten zählen dort nicht mit.' : ''}</p></Section></Page>
}
