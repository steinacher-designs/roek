import { useMemo, useState } from 'react'
import { useData } from '../lib/data'
import { db } from '../lib/db'
import { REC_LABEL, recovery, type Rec, type RecState } from '../lib/recovery'
import { ago, dayKey } from '../lib/format'
import { HEALTH_LABEL } from '../lib/health'
import { Card, Chips, NumRow, Row, Section, Sheet } from './kit'
import { toast } from './store'
import { may } from '../lib/consent'
import { need } from './consent'

const FILL: Record<RecState, string> = { fresh: 'rgba(152,161,138,.5)', almost: '#c0ab83', tired: '#b0705a' }
/* Rechte Körperhälfte, gespiegelt. Bewusst reduziert, keine anatomische Tafel. */
const BASE = 'M50 4c6.5 0 10 4.6 10 11 0 5-1.8 8.6-4 11l.4 5.4c4 2.6 12 3.4 16 6 4.6 3 5.6 8.6 6 14.6l1.6 15.4 4.4 15c1.6 6 3 13 3.6 18.6.4 4-3.6 5.6-5.4 2.2L77 84.6l-5.4-15L69 60l-1.4 13.4 1 13.6c2.6 7 3.2 15 2.4 24l-3 23c.8 6.6 1.2 12.6.2 19.6L65 175c-.4 3.6 1.8 6.6 4 9 1.4 1.8.4 4-2.4 4h-8.4c-2 0-3-1.4-2.8-3.6l.4-10.4-2-21 .4-17.6L51.6 107 50 105Z'
const FRONT: Record<string, string> = {
  Nacken: 'M50 28h5l.6 4.4c-1.6 1.6-3.6 2.6-5.6 2.8Z', Schultern: 'M66.4 37.6c5.4.6 9.4 4 10.2 10.6l-1 6c-3.6-1.6-6.8-5.2-8-9.6Z', Brust: 'M51 38.4c5-1.4 11-1.4 14.4.2 1 5 3 9.4 5.2 12-3 6-12.6 7.6-19.6 4.6Z',
  Bizeps: 'M75.4 56.6c1.6 4 2 9.6 1.6 14-2.2 1.2-4.4.4-5.4-2l-1.8-9.6c1.8.4 3.8-.6 5.6-2.4Z', Unterarme: 'M77.6 73.4c2.6 5.6 5 13 6 20.4l-2.6 1C78 88 74.8 80.6 73.2 73.8c1.4.6 3 .4 4.4-.4Z',
  Bauch: 'M51 58c5 1.6 10 1.4 14.4-.6l-.4 14c0 7-1.6 13-5.4 18.6L51 97Z', Adduktoren: 'M51.4 101l6.4-6.4c.8 9 0 18.6-3 27Z', Quadrizeps: 'M61.6 91c4.6-.8 6.6 5.6 6.6 13.6 0 9.6-2 19-4.6 25.6-3 2.2-6 1.6-7.8-1 3.6-11 4.6-24 3.4-35.4Z', Waden: 'M57 138c2.8-2 6.8-2 8.8 0 1.2 8.4-.4 18-3 26.6-1.6 1-3.4.8-4.2-.6-1.6-8-2.2-17.6-1.6-26Z',
}
const BACK: Record<string, string> = {
  Nacken: 'M50 26.6h5l1 5.8c4 2 7 3 9.4 4.2-5 1.6-10.4 2.4-15.4 2.2Z', 'Oberer Rücken': 'M51 41c5.6 0 11-.8 15.6-2.6 0 5.6 1 10 3.2 13.6-5.4 4-12.4 6.6-18.8 7Z', Schultern: 'M68.6 38.4c4.8 1 7.6 4.6 8.2 10.2l-1 5.4c-3.6-1.4-6.4-4.6-7.4-8.8Z', Latissimus: 'M51 61.4c6.6-.6 13-3 18-6.4.6 6.6-.6 14-3.6 19.6-4 3.4-9 5.6-14.4 6.4Z',
  Trizeps: 'M75.4 56.4c1.8 4.2 2.2 9.6 1.8 14-2 1.4-4.4.8-5.6-1.6l-1.8-10c2 .4 4-.6 5.6-2.4Z', Unterarme: 'M77.6 73.4c2.6 5.6 5 13 6 20.4l-2.6 1C78 88 74.8 80.6 73.2 73.8c1.4.6 3 .4 4.4-.4Z', 'Unterer Rücken': 'M51 83.4c5-.6 9.4-2.4 13-5l.6 7.6c-4 2.8-8.6 4.4-13.6 4.8Z', Gesäß: 'M51 93.2c5.4-.4 10.4-2.2 14.4-5.2 3 4.6 3.4 11 1.4 16-4.6 3.6-10.6 4.2-15.8 1.6Z', Beinbeuger: 'M54 109.6c4.6 1.2 9 .6 13-1.6.2 8.4-1.4 17-3.8 23.6-2.4 1.6-5.4 1.2-6.8-.8-1-7-1.8-14.4-2.4-21.2Z', Waden: 'M56.4 136.4c3-2 7.4-2 9.6 0 1.4 7.6 0 15.6-3 21.6-2 1.2-4.2.8-5-1-1.6-6.4-2.2-13.6-1.6-20.6Z',
}
function Figure({ parts, state, pick, sel, label }: { parts: Record<string, string>; state: Map<string, RecState>; pick: (m: string) => void; sel: string | null; label: string }) {
  const half = <>{<path d={BASE} fill="rgba(233,232,225,.085)" />}{Object.entries(parts).map(([m, p]) => <path key={m} d={p} fill={state.has(m) ? FILL[state.get(m)!] : 'rgba(233,232,225,.13)'} stroke={sel === m ? '#e9e8e1' : 'none'} strokeWidth=".9" onClick={() => pick(m)} style={{ cursor: 'pointer', transition: 'fill .3s' }} />)}</>
  return <figure className="flex-1 m-0"><svg viewBox="10 0 80 192" className="w-full max-h-[300px]" role="img" aria-label={label}><g>{half}</g><g transform="matrix(-1 0 0 1 100 0)">{half}</g></svg><figcaption className="sub text-center mt-1">{label}</figcaption></figure>
}
/** Vorder- und Rückseite nebeneinander mit Legende */
export function BodyMap({ rec, sel, set }: { rec: Rec[]; sel: string | null; set: (m: string | null) => void }) {
  const m = new Map(rec.map(r => [r.muscle, r.state])); const cur = rec.find(r => r.muscle === sel); const g = rec.filter(r => r.state === 'tired').map(r => r.muscle)
  return <><div className="flex gap-2 justify-center">{([['Vorne', FRONT], ['Hinten', BACK]] as const).map(([n, p]) => <Figure key={n} label={n} parts={p} state={m} sel={sel} pick={x => set(sel === x ? null : x)} />)}</div>
    <div className="min-h-[44px] mt-3 text-[15px]" aria-live="polite">{sel ? <p>{sel}: {cur ? `${REC_LABEL[cur.state].toLowerCase()}${cur.last ? `, zuletzt belastet ${ago(cur.last)}` : ''}` : 'in der letzten Woche nicht belastet'}</p> : g.length ? <p>Noch beansprucht: {g.join(', ')}</p> : rec.length ? <p>Alles weitgehend erholt.</p> : <p>In den letzten Tagen gab es keine Belastung.</p>}</div>
    <div className="flex flex-wrap gap-x-5 gap-y-1">{(Object.keys(FILL) as RecState[]).map(s => <span key={s} className="sub flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full" style={{ background: FILL[s] }} />{REC_LABEL[s]}</span>)}</div></>
}
export function Recovery() {
  const d = useData(); const ok = may('health'); const [sel, setSel] = useState<string | null>(null); const [sh, setSh] = useState(false); const l = useMemo(() => recovery(d.sessions, d.activities, ok ? d.body : [], { maxHr: d.settings.maxHr }), [d.sessions, d.activities, d.body, d.settings.maxHr, ok]); const today = dayKey(); const own = d.body.some(b => b.date === today && b.key.startsWith('c:'))
  const vals = ['sleep', 'hrv', 'rhr'].map(k => ({ k, b: d.body.filter(b => b.key === k).pop() })).filter(x => ok && x.b && x.b.date >= dayKey(Date.now() - 2 * 864e5))
  return <Section title="Regeneration" action={<button className="link" onClick={() => void need('health').then(y => { if (y) setSh(true) })}>{own ? 'Angaben ändern' : 'Wie geht’s dir?'}</button>}><Card className="px-[18px] pt-5 pb-4"><BodyMap rec={l} sel={sel} set={setSel} /></Card>
    {!!vals.length && <p className="sub mt-2.5 px-1">{vals.map(({ k, b }) => `${HEALTH_LABEL[k][0]} ${HEALTH_LABEL[k][1](b!.value)}`).join(', ')}</p>}<p className="sub mt-1.5 px-1">Grobe Schätzung aus Sätzen, Ausdauer und Erholungszeit. Kein medizinischer Wert.</p>{sh && <CheckIn onClose={() => setSh(false)} />}</Section>
}
/** Freiwillig, wird nie von selbst abgefragt */
function CheckIn({ onClose }: { onClose: () => void }) {
  const d = useData(); const t = dayKey(); const v = (k: string) => d.body.find(b => b.id === `${k}:${t}`)?.value ?? null; const put = (k: string, x: number | null) => void (x == null ? db.body.delete(`${k}:${t}`) : db.body.put({ id: `${k}:${t}`, key: k, date: t, value: x })); const C = ({ k, l, o }: { k: string; l: string; o: [string, string][] }) => <div className="py-3"><div className="mb-2">{l}</div><Chips wrap label={l} value={v(k) == null ? null : String(v(k))} set={x => put(k, v(k) === +x ? null : +x)} options={o} /></div>
  return <Sheet title="Wie geht’s dir heute?" sub="Freiwillig. Verfeinert nur die Schätzung." onClose={onClose}><div className="rows -mx-[18px]"><NumRow label="Schlaf" unit="h" step={0.5} value={v('c:sleep') ?? v('sleep')} set={x => put('c:sleep', x)} /></div>{C({ k: 'c:energy', l: 'Energie', o: [['1', 'Wenig'], ['2', 'Normal'], ['3', 'Viel']] })}{C({ k: 'c:sore', l: 'Muskelkater', o: [['1', 'Keiner'], ['2', 'Etwas'], ['3', 'Deutlich']] })}<Row label="Heutige Angaben entfernen" chevron={false} onClick={async () => { await db.body.bulkDelete(['c:sleep', 'c:energy', 'c:sore'].map(k => `${k}:${t}`)); toast('Entfernt'); onClose() }} /></Sheet>
}
