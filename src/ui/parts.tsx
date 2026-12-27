import { lazy, Suspense } from 'react'
import { flag } from '../lib/remote'
import { adapted, adaptOn } from '../lib/adaptday'
import type { Activity, EnduranceTarget, Template } from '../lib/types'
import { SportIcon } from './brand'
import { expectedDuration } from '../lib/stats'
import { useData, type Data } from '../lib/data'
import { ago, clock, hm, km, num, pace, plural } from '../lib/format'
import { active, makeSession } from '../lib/active'
import { routineSec } from '../lib/routine'
import { asset, ask, go, toast } from './store'
import type { ReactNode } from 'react'

/** Farbstich je Hintergrund, damit Foto und Oberfläche zusammengehören */
export const TINT: Record<string, string> = { forest: '#6b7452', obsidian: '#5c6152', concrete: '#6c6d62', iron: '#5b6468' }
export const bgLayers = (bg: string, url: string) => (TINT[bg] ? `linear-gradient(${TINT[bg]}, ${TINT[bg]}), url(${url})` : `url(${url})`)
const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7)
/** Detailfoto je Trainingsart. Kraftvorlagen wechseln zwischen Stahl, Stein und Beton, der Ausschnitt hängt am Namen. */
export const photo = (sport: string, name = '', color = '#747c63'): React.CSSProperties => {
  const h = hash(name); const f = sport === 'run' ? 't-run' : sport === 'ride' ? 't-ride' : ['t-strength', 't-concrete', 't-iron', 't-stone'][h % 4]
  return { backgroundImage: `url(${asset(`bg/${f}.webp`)})`, backgroundPosition: `${h % 100}% ${sport === 'strength' ? (h >> 5) % 100 : 40}%`, backgroundSize: sport === 'ride' ? 'cover' : '150%', ['--c' as string]: color }
}
/** Letzter Einsatz einer Vorlage */
export const lastUse = (t: Template, d: Data) => Math.max(0, ...d.sessions.filter(s => s.templateId === t.id).map(s => s.startedAt), ...d.activities.filter(a => a.templateId === t.id).map(a => a.startedAt)) || null
const minutes = (sec: number) => `${Math.max(5, Math.round(sec / 300) * 5)} min`
export function describe(t: Template, d: Data): string {
  if (t.role) return `${plural(t.steps?.length ?? 0, 'Übung', 'Übungen')}, ca. ${Math.max(1, Math.round(routineSec(t) / 60))} min`
  const e = fullDuration(t, d); const m = `${e.measured ? '' : 'ca. '}${minutes(e.sec)}`
  return t.sport === 'strength' ? `${plural(t.items.length, 'Übung', 'Übungen')}, ${m}` : t.endurance?.min || t.endurance?.km ? targetText(t.endurance) : m
}
/** Vorgaben einer Ausdauereinheit in einer Zeile */
export const targetText = (e?: EnduranceTarget | null) => (e ? [e.km ? `${num(e.km, 2)} km` : null, e.min ? `${num(e.min, 0)} min` : null, e.pace ? pace(e.pace) : null, e.intervals ? `${e.intervals.reps} × ${clock(e.intervals.work)}, dazwischen ${clock(e.intervals.rest)}` : null, e.intensity || null].filter(Boolean).join(', ') : '')
/** Tatsächliche Werte einer Aktivität */
export const actualText = (a: Activity) => { const t = a.moving ?? a.duration; return [a.distance ? km(a.distance, 2) : null, `${hm(a.duration)} h`, a.distance && t ? (a.sport === 'ride' ? `${num((a.distance / t) * 3.6, 1)} km/h` : a.sport === 'run' ? pace(t / (a.distance / 1000)) : null) : null, a.avgHr ? `${num(a.avgHr, 0)} bpm` : null].filter(Boolean).join(', ') }
/** Training samt Warm-up und Cool-down */
const fullDuration = (t: Template, d: Data) => { const e = expectedDuration(t, d.sessions, d.activities, d.settings); return { ...e, sec: e.sec + routineSec(d.routine(t.warmId)) + routineSec(d.routine(t.coolId)) } }
const TplCover = lazy(() => import('../studio/TplCover'))
/** Selbst gestaltetes Cover, nur mit eingeschaltetem Studio */
export function Cover({ t, className, w }: { t: Template; className?: string; w?: number }) { const s = useData().settings; return s.ext.studio && flag('studio') ? <Suspense fallback={null}><TplCover id={t.id} className={className} w={w} /></Suspense> : null }
export function TemplateCard({ t, onClick, badge }: { t: Template; onClick: () => void; badge?: ReactNode }) {
  const d = useData(); const l = lastUse(t, d)
  return <button onClick={onClick} className="glass press text-left overflow-hidden flex flex-col">
    <span className="photo block h-[92px] rounded-[25px] rounded-b-[14px] w-full" style={photo(t.sport, t.name, t.color)}><span className="flex justify-between p-3.5 text-[var(--ink)]"><SportIcon sport={t.sport} size={21} />{badge}</span>{!badge && <Cover t={t} className="!absolute right-3 top-3 w-[58px] z-10" />}</span>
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
  // Eine übernommene Anpassung gilt nur für heute. Die Vorlage bleibt, wie sie ist.
  const ad = o.template?.items.length && !o.shortened && !o.repeat && adaptOn(d.settings) ? await adapted(o.template.id) : undefined
  const s = makeSession(d, { bodyWeight: d.bodyWeight, warm: o.template?.role ? o.template : d.routine(o.template?.warmId), ...o, ...(ad ? { template: { ...o.template!, items: ad.items! } } : {}) })
  if (ad) s.adapt = { id: ad.id, score: ad.score, ease: true }
  await active.start(s); go('/session')
}
export const Dot = ({ c, size = 9 }: { c: string; size?: number }) => <span className="inline-block rounded-full shrink-0" style={{ width: size, height: size, background: c }} />
