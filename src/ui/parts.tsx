import type { Session, Template } from '../lib/types'
import { SportIcon } from './brand'
import { expectedDuration } from '../lib/stats'
import { useData, type Data } from '../lib/data'
import { ago, dayKey, plural } from '../lib/format'
import { active, makeSession } from '../lib/active'
import { ask, go, toast } from './store'
import type { ReactNode } from 'react'

/** Farbstich je Hintergrund, damit Foto und Oberfläche zusammengehören */
const TINT: Record<string, string> = { forest: '#6b7452', obsidian: '#5c6152', concrete: '#6c6d62', iron: '#5b6468' }
export const bgLayers = (bg: string, url: string) => (TINT[bg] ? `linear-gradient(${TINT[bg]}, ${TINT[bg]}), url(${url})` : `url(${url})`)
const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7)
/** Detailfoto je Trainingsart. Kraftvorlagen wechseln zwischen Stahl, Stein und Beton, der Ausschnitt hängt am Namen. */
export const photo = (sport: string, name = '', color = '#747c63'): React.CSSProperties => {
  const h = hash(name); const f = sport === 'run' ? 't-run' : sport === 'ride' ? 't-ride' : ['t-strength', 't-concrete', 't-iron', 't-stone'][h % 4]
  return { backgroundImage: `url(${import.meta.env.BASE_URL}bg/${f}.webp)`, backgroundPosition: `${h % 100}% ${sport === 'strength' ? (h >> 5) % 100 : 40}%`, backgroundSize: sport === 'ride' ? 'cover' : '150%', ['--c' as string]: color }
}
/** Letzter Einsatz einer Vorlage */
export const lastUse = (t: Template, d: Data) => Math.max(0, ...d.sessions.filter(s => s.templateId === t.id).map(s => s.startedAt), ...d.activities.filter(a => a.templateId === t.id).map(a => a.startedAt)) || null
export const minutes = (sec: number) => `${Math.max(5, Math.round(sec / 300) * 5)} min`
export function describe(t: Template, d: Data): string {
  const e = expectedDuration(t, d.sessions, d.activities, d.settings); const m = `${e.measured ? '' : 'ca. '}${minutes(e.sec)}`
  return t.sport === 'strength' ? `${plural(t.items.length, 'Übung', 'Übungen')}, ${m}` : [t.endurance?.km ? `${t.endurance.km} km` : t.endurance?.intervals ? `${t.endurance.intervals.reps} Intervalle` : null, m].filter(Boolean).join(', ')
}
export function TemplateCard({ t, onClick, badge }: { t: Template; onClick: () => void; badge?: ReactNode }) {
  const d = useData(); const l = lastUse(t, d)
  return <button onClick={onClick} className="glass press text-left overflow-hidden flex flex-col">
    <span className="photo block h-[92px] rounded-[25px] rounded-b-[14px] w-full" style={photo(t.sport, t.name, t.color)}><span className="flex justify-between p-3.5 text-[var(--ink)]"><SportIcon sport={t.sport} size={21} />{badge}</span></span>
    <span className="block px-3.5 pt-3 pb-3.5 w-full"><span className="block text-[19px] font-medium tracking-[-.025em] leading-tight truncate">{t.name}.</span><span className="sub block truncate mt-0.5">{t.desc || t.muscles.join(', ') || 'Eigene Vorlage'}</span><span className="block text-[13px] text-[var(--ink-3)] mt-2.5 leading-[1.45]">{describe(t, d)}<br />{l ? `zuletzt ${ago(l)}` : 'noch nicht trainiert'}</span></span>
  </button>
}
/** Laufendes Training schützen, bevor ein neues beginnt */
export async function startSession(d: Data, o: Parameters<typeof makeSession>[1]) {
  const cur = active.get()
  if (cur) {
    const r = await ask({ title: `${cur.name} läuft noch`, text: 'Es kann immer nur ein Training aufgezeichnet werden.', actions: [{ label: 'Laufendes Training öffnen', value: 'open', kind: 'main' }, { label: 'Verwerfen und neu starten', value: 'new', kind: 'rust' }] })
    if (r === 'open') return go('/session'); if (r !== 'new') return
    const old = await active.discard(); if (old) toast('Vorheriges Training verworfen')
  }
  await active.start(makeSession(d, { bodyWeight: d.bodyWeight, ...o })); go('/session')
}
export const sessionDay = (s: Session) => dayKey(s.startedAt)
export const Dot = ({ c, size = 9 }: { c: string; size?: number }) => <span className="inline-block rounded-full shrink-0" style={{ width: size, height: size, background: c }} />
