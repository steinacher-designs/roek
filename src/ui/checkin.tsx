import { useData } from '../lib/data'
import { db, remove } from '../lib/db'
import { fromMask, toMask } from '../lib/recovery'
import { MUSCLES } from '../data/exercises'
import { dayKey } from '../lib/format'
import { HEALTH_LABEL } from '../lib/health'
import { NAMES } from '../lib/sources'
import { PAIN } from '../lib/adapt'
import { Btn, Chips, Sheet } from './kit'

const KEYS = ['c:sq', 'c:sleep', 'c:feel', 'c:energy', 'c:sore', 'c:areas', 'c:mot', 'c:pain', 'c:hurt']
/** Sechs Fragen, jede mit einem Tipp beantwortet. Jede Antwort wird sofort gesichert, alles ist freiwillig. */
export function CheckInSheet({ onClose }: { onClose: () => void }) {
  const d = useData(); const t = dayKey(); const v = (k: string) => d.body.find(b => b.id === `${k}:${t}`)?.value ?? null; const put = (k: string, x: number | null) => void (x == null ? remove('body', `${k}:${t}`) : db.body.put({ id: `${k}:${t}`, key: k, date: t, value: x })); const slept = v('sleep'); const from = NAMES[d.body.find(b => b.id === `sleep:${t}`)?.src ?? '']; const sore = v('c:sore'); const pain = v('c:pain') === 1; const any = KEYS.some(k => v(k) != null)
  const Q = ({ k, l, o }: { k: string; l: string; o: [string, string, string] }) => <div className="py-2.5"><div className="mb-2">{l}</div><Chips wrap label={l} value={v(k) == null ? null : String(v(k))} set={x => put(k, v(k) === +x ? null : +x)} options={o.map((n, i) => [String(i + 1), n] as [string, string])} /></div>
  const Area = ({ k, l }: { k: string; l: string }) => { const on = fromMask(v(k)); return <div className="py-2.5"><div className="mb-2">{l}</div><Chips wrap label={l} value={on} set={m => put(k, toMask(on.includes(m) ? on.filter(x => x !== m) : [...on, m]) || null)} options={MUSCLES.map(m => [m, m] as [string, string])} /></div> }
  return <Sheet title="Check-in" sub="Wenige Sekunden, alles freiwillig" onClose={onClose} footer={<Btn className="w-full" onClick={onClose}>Fertig</Btn>}>
    {slept != null ? <p className="py-2.5 text-[var(--ink-2)]">Schlaf{from ? `, ${from}` : ''}: {HEALTH_LABEL.sleep[1](slept)}</p> : Q({ k: 'c:sq', l: 'Wie hast du geschlafen?', o: ['Schlecht', 'Geht so', 'Gut'] })}
    {Q({ k: 'c:feel', l: 'Wie fühlst du dich?', o: ['Nicht gut', 'Normal', 'Gut'] })}{Q({ k: 'c:energy', l: 'Wie viel Energie hast du?', o: ['Wenig', 'Normal', 'Viel'] })}{Q({ k: 'c:sore', l: 'Hast du Muskelkater?', o: ['Keinen', 'Etwas', 'Deutlich'] })}{(sore ?? 0) > 1 && Area({ k: 'c:areas', l: 'Wo hast du Muskelkater?' })}{Q({ k: 'c:mot', l: 'Wie motiviert bist du?', o: ['Wenig', 'Normal', 'Sehr'] })}
    <div className="py-2.5"><div className="mb-2">Hast du Schmerzen, die kein Muskelkater sind?</div><Chips wrap label="Schmerzen" value={v('c:pain') == null ? null : pain ? '1' : '0'} set={x => { put('c:pain', v('c:pain') === +x ? null : +x); if (x === '0') put('c:hurt', null) }} options={[['0', 'Nein'], ['1', 'Ja']]} /></div>{pain && <>{Area({ k: 'c:hurt', l: 'Wo tut es weh?' })}<p className="text-[14.5px] leading-relaxed text-[var(--sand-ink)] pb-2">{PAIN}</p></>}
    {any && <button className="link min-h-[44px]" onClick={() => { for (const k of KEYS) if (v(k) != null) put(k, null) }}>Heutige Angaben entfernen</button>}</Sheet>
}
