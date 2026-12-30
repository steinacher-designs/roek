import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useData } from '../lib/data'
import { useActive } from '../lib/active'
import { db } from '../lib/db'
import { explainReady, ZONE, type Factor, type Ready, type Zone } from '../lib/adapt'
import { useAdapt } from '../lib/adaptday'
import { ago, dateShort, dayKey } from '../lib/format'
import { CheckInSheet } from './checkin'
import { go } from './store'

export const TONE: Record<Zone, string> = { high: '#a9b39a', ready: 'var(--accent)', low: '#c0ab83', tired: '#c08066' }
/** Offener Bogen mit Zahl. Ohne genug Daten bleibt er leer. */
export function Dial({ r, size = 74 }: { r: Ready; size?: number }) {
  const R = 42; const len = 2 * Math.PI * R * 0.75; const v = (r.score ?? 0) / 100
  return <span className="relative grid place-items-center shrink-0" style={{ width: size, height: size }}><svg viewBox="0 0 100 100" width={size} height={size} className="absolute inset-0" aria-hidden><g transform="rotate(135 50 50)" fill="none" strokeWidth={size > 100 ? 5 : 6.5} strokeLinecap="round"><circle cx="50" cy="50" r={R} stroke="rgba(233,232,225,.12)" strokeDasharray={`${len} 400`} />{r.score != null && <circle cx="50" cy="50" r={R} stroke={TONE[r.zone!]} strokeDasharray={`${Math.max(0.1, len * v)} 400`} style={{ transition: 'stroke-dasharray .6s cubic-bezier(.22,.8,.24,1)' }} />}</g></svg><span className="font-medium tracking-[-.045em]" style={{ fontSize: size * 0.36 }}>{r.score ?? '–'}</span></span>
}
/** Letzter Abgleich je Quelle. Ohne Verbindung nur eigene Angaben. */
export function useSynced() { const l = useLiveQuery(async () => { const out: [string, number][] = []; for (const [k, n] of [['garmin', 'Garmin'], ['strava', 'Strava'], ['apple', 'Apple Health'], ['band', 'RØK Band']]) { const on = k === 'apple' || (await db.meta.get(`on:${k}`))?.value; const v = (await db.meta.get(`last:${k}`))?.value as number | undefined; if (on && v) out.push([n, v]) } return out }, []); return l ?? [] }
const when = (t: number) => { const m = Math.round((Date.now() - t) / 6e4); return m < 2 ? 'gerade eben' : m < 60 ? `vor ${m} min` : dayKey(t) === dayKey() ? `heute um ${new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}` : ago(t) }
export const syncText = (l: [string, number][]) => (l.length ? l.map(([n, t]) => `${n} ${when(t)}`).join(', ') : 'Aus deinen Trainings und Angaben')
export function AdaptCard() {
  const d = useData(); const live = useActive(); const a = useAdapt(d); const sync = useSynced(); const [check, setCheck] = useState(false); if (!a.on || !a.ready || live) return null
  const r = a.ready; const own = d.body.some(b => b.date === a.day && b.key.startsWith('c:')); const p = a.proposal; const x = a.today.at(-1); const done = d.sessions.some(s => dayKey(s.startedAt) === a.day) || d.activities.some(s => s.day === a.day)
  const line = x ? x.choice === 'keep' ? 'Du bleibst beim Original' : `Übernommen: ${x.title}` : done && !a.entry ? null : p && p.kind !== 'keep' ? `${p.title}: ${p.short}` : a.entry && a.cfg.suggest ? 'Training wie geplant' : null
  return <><div className="glass mt-4 overflow-hidden"><button className="press w-full text-left flex items-center gap-4 px-[18px] pt-4 pb-3.5" onClick={() => go('/adapt')} aria-label={`RØK ADAPT, ${r.score == null ? 'noch zu wenig Daten' : `Bereitschaft ${r.score}, ${ZONE[r.zone!]}`}`}><Dial r={r} /><span className="flex-1 min-w-0"><span className="block text-[17px] font-medium tracking-[-.02em]">{r.score == null ? 'Noch zu wenig Daten' : ZONE[r.zone!]}</span><span className="block text-[14px] leading-snug text-[var(--ink-2)] mt-0.5">{explainReady(r)}</span></span><ChevronRight size={17} strokeWidth={1.6} className="opacity-50 shrink-0" /></button>
    {(line || (a.cfg.check && !own && !done)) && <div className="mx-[18px] border-t border-white/[.07] flex items-center gap-3 min-h-[48px]"><span className="flex-1 min-w-0 text-[14.5px] leading-snug py-2.5">{line ?? 'Wie geht es dir heute?'}</span>{a.cfg.check && !own && !done && <button className="chip press shrink-0" onClick={() => setCheck(true)}>Check-in</button>}</div>}
    <p className="sub px-[18px] pb-3.5 pt-1 !text-[12.5px]">{syncText(sync)}</p></div>{check && <CheckInSheet onClose={() => setCheck(false)} />}</>
}
export const dayText = (day: string) => (day === dayKey() ? 'Heute' : dateShort(day))
/** Ein Einflusswert mit Richtung und eigenem Vergleich */
export const Bar = ({ f }: { f: Factor }) => <div className="px-[18px] py-3"><div className="flex justify-between gap-3"><span>{f.label}</span><span className="sub">{f.s <= -0.3 ? 'zieht nach unten' : f.s >= 0.3 ? 'hebt an' : 'üblich'}</span></div><div className="relative h-[4px] rounded-full bg-white/[.08] mt-2.5" aria-hidden><span className="absolute left-1/2 top-[-3px] w-px h-[10px] bg-white/25" /><span className="absolute h-full rounded-full" style={{ background: f.s < 0 ? TONE.tired : TONE.ready, width: `${Math.abs(f.s) * 50}%`, ...(f.s < 0 ? { right: '50%' } : { left: '50%' }) }} /></div><p className="sub mt-2">{f.text}{f.own ? ', deine Angabe' : ''}</p></div>
