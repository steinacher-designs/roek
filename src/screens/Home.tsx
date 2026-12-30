import { MyAvatar } from '../ui/avatar'
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Utensils, BookOpen, CalendarPlus, Camera, Check, ChevronRight, Watch, Disc3, FileUp, Menu, Percent, Play, Plus, Repeat, UsersRound, GalleryVerticalEnd } from 'lucide-react'
import { useData } from '../lib/data'
import { useActive } from '../lib/active'
import type { PlanEntry, Session } from '../lib/types'
import { elapsed, sessionStats } from '../lib/calc'
import { planState, records, streak, summarize } from '../lib/stats'
import { addDays, ago, dateLong, dateShort, dayKey, DAYS2, fromKey, hm, hms, isoWeek, kg, num, plural, unitFor, weekStart } from '../lib/format'
import { inBreak } from '../lib/stats'
import { benchValue, fmtBench, lowerIsBetter, milestones } from '../lib/awards'
import { materialize, moveEntry } from '../lib/plan'
import { db, patchSettings } from '../lib/db'
import { extOn, pending, social, socialOn } from '../lib/social'
import { flag, remote } from '../lib/remote'
import { may } from '../lib/consent'
import { vitalCfg } from '../lib/vital'
import { HomeNotices } from './Feedback'
import { AdaptCard } from '../ui/adapt'
import { adaptOn } from '../lib/adaptday'
import { deloading, deloadWeek, stalled } from '../lib/deload'
import { freshRecap } from '../lib/recap'
import { Btn, Card, Header, Page, Row, Rows, Sheet } from '../ui/kit'
import { DEMO, go, studioNews, toast, useHour, useNow, useStore } from '../ui/store'
import { SportIcon, Wordmark } from '../ui/brand'
import { actualText, describe, photo, startSession, targetText } from '../ui/parts'
import { PercentSheet, PlateSheet } from '../ui/tools'

const FuelCard = lazy(() => import('../fuel/Card')); const BandCard = lazy(() => import('../band/Card'))
export const DASH: [string, string][] = [['sessions', 'Einheiten'], ['time', 'Trainingszeit'], ['km', 'Ausdauer in km'], ['volume', 'Arbeitsvolumen'], ['strength', 'Krafttrainings'], ['endurance', 'Ausdauereinheiten'], ['streak', 'Serie voller Wochen'], ['weight', 'Körpergewicht'], ['last', 'Letztes Training'], ['goal', 'Nächstes Ziel'], ['record', 'Letzter Rekord']]
const FIG = ['sessions', 'time', 'km', 'volume', 'strength', 'endurance', 'streak', 'weight']

/** Eingang zu RØK STUDIO, nur wenn es eingeschaltet ist */
export const StudioLink = () => { const n = useStore(studioNews); return <button className="pill press relative" aria-label={n ? 'Studio, neue Mitteilung' : 'Studio'} onClick={() => go(n ? '/studio/freunde' : '/studio')}><GalleryVerticalEnd size={18} strokeWidth={1.5} />{n && <span className="absolute top-[9px] right-[9px] w-[7px] h-[7px] rounded-full bg-[var(--accent)]" />}</button> }
export default function Home() {
  const d = useData(); const s = useActive(); useHour(); const today = dayKey(); const mon = weekStart(today); useStore(remote); const [menu, setMenu] = useState(false); const [tool, setTool] = useState<'pct' | 'plates' | null>(null)
  useEffect(() => { void materialize(mon, addDays(mon, 6)) }, [mon])
  const sum = useMemo(() => summarize(d.sessions, d.activities, mon, addDays(mon, 6), d.settings.bwVolume), [d.sessions, d.activities, mon, d.settings.bwVolume]); const goal = d.goal(mon)
  const [pick, setPick] = useState<string | null>(null); const sel = pick && pick >= mon && pick <= addDays(mon, 6) ? pick : today; const pr = useMemo(() => records(d.sessions).pop(), [d.sessions]); const cw = isoWeek(today).week
  const lastS = [...d.sessions].sort((a, b) => b.startedAt - a.startedAt)[0]; const lastA = [...d.activities].sort((a, b) => b.startedAt - a.startedAt)[0]; const last = !lastA || (lastS && lastS.startedAt > lastA.startedAt) ? lastS : lastA
  const nextGoal = useMemo(() => { const f = { ...d, weekGoal: d.goal }; const c = d.benchmarks.map(b => { const v = benchValue(b, f); const low = lowerIsBetter(b); const m = milestones(b, low ? 0 : v ?? 0).find(x => (v == null ? true : low ? v > x : v < x)); return m == null ? null : { b, v, m, p: v == null ? 0 : low ? m / v : v / m } }).filter(x => !!x); return c.sort((a, b) => b!.p - a!.p)[0] }, [d])
  const show = d.settings.dashboard; const fig: Record<string, [string, string]> = {
    sessions: [`${sum.total}/${goal}`, 'Einheiten'], time: [hm(sum.time), 'h Trainingszeit'], km: [num(sum.km, 1), 'km Ausdauer'], volume: [num(sum.volume / 1000, 1), 't Volumen'], strength: [String(sum.strength), 'Kraft'], endurance: [String(sum.endurance), 'Ausdauer'],
    streak: [String(show.includes('streak') ? streak(d.sessions, d.activities, d.breaks, d.goal) : 0), 'Wochen Serie'], weight: [d.bodyWeight ? kg(d.bodyWeight) : '–', 'Körpergewicht'],
  }
  const any = !!lastS || !!lastA; const cardio = d.activities.some(a => a.distance)
  // Nullen, die noch nichts bedeuten, bleiben weg. Eine leere Woche zeigt weiterhin 0 von n.
  const figs = any ? show.filter(k => FIG.includes(k) && !(k === 'km' && !cardio) && !(k === 'endurance' && !d.activities.length) && !((k === 'volume' || k === 'strength') && !d.sessions.length) && !(k === 'weight' && !d.bodyWeight)) : []; const lines = show.filter(k => ['last', 'goal', 'record'].includes(k))
  const fuel = d.settings.ext.fuel && flag('fuel') ? d.settings.fuel?.home ?? 'mid' : null; const Fuel = ({ at }: { at: string }) => (fuel === at ? <Suspense fallback={null}><FuelCard /></Suspense> : null)
  const run = (f: () => void) => { setMenu(false); f() }
  return <Page docked={!!s}>
    <Header left={<button className="pill press" aria-label="Menü" onClick={() => setMenu(true)}><Menu size={20} strokeWidth={1.6} /></button>} title={<Wordmark height={18} />} right={<div className="flex gap-2">{socialOn(d.settings) && <DuoDot />}{d.settings.ext.studio && flag('studio') && <StudioLink />}<button className="pill press !px-4" onClick={() => go('/plan')} aria-label={`Kalenderwoche ${cw}, Plan öffnen`}><span className="text-[var(--ink-2)]">KW {cw}</span></button></div>} />
    <div className="ml-1 -mt-1 flex items-center gap-3"><div className="flex-1 min-w-0"><p className="text-[22px] leading-tight font-medium tracking-[-.025em] truncate" lang="en" data-testid="hello">{hello(d.settings.name)}</p><p className="text-[17px] text-[var(--ink-2)] mt-0.5">{dateLong(sel)}</p></div>{d.settings.avatarHome && <button className="press rounded-full shrink-0 w-11 h-11 grid place-items-center" aria-label="Zum Profil" onClick={() => go('/profil')}><MyAvatar size={42} /></button>}</div>
    <div className="grid grid-cols-7 mt-4 mb-6" role="group" aria-label="Diese Woche">{Array.from({ length: 7 }, (_, i) => addDays(mon, i)).map((k, i) => {
      const p = d.plan.filter(x => x.date === k); const extra = [...d.sessions.filter(x => dayKey(x.startedAt) === k && !p.some(q => q.sessionId === x.id)).map(x => x.color), ...d.activities.filter(x => x.day === k && !p.some(q => q.activityId === x.id)).map(() => '#82988B')]; const t = k === today; const on = k === sel
      return <button key={k} aria-pressed={on} className="press flex flex-col items-center gap-2 py-2.5 rounded-[20px]" style={on ? { background: 'rgba(233,232,225,.115)' } : undefined} onClick={() => setPick(k)} aria-label={`${DAYS2[i]}, ${[...p.map(x => `${x.name} ${STATE[dayState(x)]}`), ...(extra.length ? [`${extra.length} weitere erledigt`] : [])].join(', ') || 'frei'}`}><span className={`text-[13px] ${t ? 'font-semibold' : 'text-[var(--ink-2)]'}`}>{DAYS2[i]}</span><span className="flex gap-[3px] h-[26px] items-center">{!p.length && !extra.length ? <span className="w-[3px] h-[3px] rounded-full bg-white/40" /> : <>{p.map(x => <Bead key={x.id} c={x.color} st={dayState(x)} />)}{extra.map((c, n) => <Bead key={n} c={c} st="done" />)}</>}</span></button> })}</div>

    {fuel === 'top' && <div className="-mt-4 mb-4">{Fuel({ at: 'top' })}</div>}
    {s ? <Card><div className="photo rounded-[25px] rounded-b-[16px] px-5 pt-5 pb-14" style={photo(s.sport, s.name, s.color)}><span className="text-[15px]">{s.pausedAt ? 'Pausiert' : 'Läuft gerade'}</span></div><div className="px-5 -mt-7 pb-5 relative z-10"><h1 className="text-[44px] leading-none font-medium tracking-[-.045em]">{s.name}.</h1><LiveClock s={s} /><Btn className="w-full mt-5" onClick={() => go('/session')}><Play size={16} fill="currentColor" strokeWidth={0} />Training fortsetzen</Btn></div></Card> : <div key={sel} className={pick ? 'swap' : ''}><DayCard day={sel} today={today} /></div>}
    {Fuel({ at: 'mid' })}<AdaptCard />{d.settings.ext.band && flag('band') && vitalCfg(d.settings).home && <Suspense fallback={null}><BandCard /></Suspense>}{flag('recaps') && <RecapHint />}<DeloadHint />{!DEMO && <HomeNotices />}

    {!!figs.length && <div className="mt-7 grid gap-x-4 gap-y-6 px-1" style={{ gridTemplateColumns: `repeat(${Math.min(3, figs.length)}, 1fr)` }}>{figs.map(k => <div key={k}><div className="text-[27px] leading-none tracking-[-.04em] font-medium">{fig[k][0]}</div><div className="sub mt-1.5">{fig[k][1]}</div></div>)}</div>}
    {!!lines.length && <Rows className="mt-7">{lines.map(k => k === 'last' ? last ? <Row key={k} label={last.name} sub={`Letztes Training, ${ago(last.startedAt)}`} value={`${hm(last.duration)} h`} chevron onClick={() => go('exercises' in last ? `/log/${last.id}` : `/aktivitaet/${last.id}`)} /> : <Row key={k} label="Noch keine Trainings" />
      : k === 'goal' ? nextGoal ? <Row key={k} label={`${nextGoal.b.name}, ${fmtBench(nextGoal.b, nextGoal.m)}`} sub={nextGoal.v == null ? 'Nächstes Ziel' : `Nächstes Ziel, aktuell ${fmtBench(nextGoal.b, nextGoal.v)}`} chevron onClick={() => go('/auszeichnungen/ziele')} /> : <Row key={k} label="Ziel festlegen" sub="Zum Beispiel 100 kg Bankdrücken" onClick={() => go('/auszeichnungen/ziele')} />
        : pr ? <Row key={k} label={`${pr.name}, ${pr.kind === 'weight' ? kg(pr.value, unitFor(pr.exerciseId)) : `${pr.value} Wdh.`}`} sub={`Letzter Rekord, ${ago(pr.at)}`} chevron onClick={() => go(`/uebung/${pr.exerciseId}`)} /> : null)}</Rows>}

    {fuel === 'end' && <div className="mt-7">{Fuel({ at: 'end' })}</div>}
    {menu && <Sheet title="Schnellzugriff" onClose={() => setMenu(false)}><div className="rows -mx-[18px]">
      <Row icon={<Plus size={19} strokeWidth={1.6} />} label="Freies Training starten" chevron={false} onClick={() => run(() => startSession(d, {}))} />
      {lastS && <Row icon={<Repeat size={18} strokeWidth={1.6} />} label="Letztes Training wiederholen" sub={`${lastS.name}, ${ago(lastS.startedAt)}`} chevron={false} onClick={() => run(() => startSession(d, { repeat: lastS }))} />}
      <Row icon={<CalendarPlus size={18} strokeWidth={1.6} />} label="Training nachtragen" chevron={false} onClick={() => run(() => go('/log/neu'))} />
      <Row icon={<SportIcon sport="run" size={20} />} label="Lauf oder Radfahrt eintragen" chevron={false} onClick={() => run(() => go('/aktivitaet/neu'))} />
      {d.settings.ext.studio && flag('studio') && <Row icon={<GalleryVerticalEnd size={18} strokeWidth={1.6} />} label="Studio" chevron={false} onClick={() => run(() => go('/studio'))} />}
      <Row icon={<Percent size={18} strokeWidth={1.6} />} label="Prozentrechner" chevron={false} onClick={() => run(() => setTool('pct'))} />
      <Row icon={<Disc3 size={18} strokeWidth={1.6} />} label="Scheibenrechner" chevron={false} onClick={() => run(() => setTool('plates'))} />
      <Row icon={<BookOpen size={18} strokeWidth={1.6} />} label="Trainingsbuch" chevron={false} onClick={() => run(() => go('/training/buch'))} />
      {flag('scanner') && <Row icon={<Camera size={18} strokeWidth={1.6} />} label="Trainingsbuch scannen" chevron={false} onClick={() => run(() => go('/scanner'))} />}
      {fuel && <Row icon={<Utensils size={18} strokeWidth={1.6} />} label="FUEL" sub="Essen und Rezepte" chevron={false} onClick={() => run(() => go('/fuel'))} />}
      <Row icon={<FileUp size={18} strokeWidth={1.6} />} label="Aktivitätsdatei importieren" sub="FIT, GPX oder TCX" chevron={false} onClick={() => run(() => go('/verbindungen'))} />
    </div></Sheet>}
    {tool === 'pct' && <PercentSheet onClose={() => setTool(null)} />}{tool === 'plates' && <PlateSheet onClose={() => setTool(null)} />}
  </Page>
}
/** Zugang zu Duo, Battle und For you. Nur sichtbar, wenn eingeschaltet. */
function DuoDot() { const s = useStore(social); const e = extOn(useData().settings); const w = pending(s, e); return <button className="pill press relative" aria-label={w ? 'Duo und Battle, etwas wartet auf dich' : 'Duo und Battle'} onClick={() => go(e.duo ? '/duo' : '/duo/battle')}><UsersRound size={19} strokeWidth={1.5} />{w && <span className="absolute top-[9px] right-[9px] w-[7px] h-[7px] rounded-full bg-[var(--accent)]" />}</button> }
/** Leichte Woche: einmal dezent vorschlagen, nie von selbst beginnen */
function DeloadHint() {
  const d = useData(); const [open, setOpen] = useState(false); const names = useMemo(() => stalled(d.sessions, d.exercises, d.settings), [d.sessions, d.exercises, d.settings]); const on = deloading(d.settings)
  if (!on && adaptOn(d.settings)) return null // schlägt dann ADAPT vor
  if (on) return <Rows className="mt-3"><Row label="Leichte Woche" sub={`Bis ${dateShort(d.settings.deload!.to)}, weniger Gewicht und ein Satz weniger`} value={<button className="link" onClick={() => { const old = d.settings.deload; void patchSettings({ deload: null }); toast('Leichte Woche beendet', () => patchSettings({ deload: old })) }}>Beenden</button>} /></Rows>
  if (!names.length || !may('training')) return null
  return <><Rows className="mt-3"><Row label="Zeit für eine leichte Woche?" sub={`${names.length} Übungen stehen seit einer Weile`} chevron onClick={() => setOpen(true)} /></Rows>{open && <Sheet title="Leichte Woche" onClose={() => setOpen(false)}><p className="leading-relaxed text-[var(--ink-2)]">Du trainierst seit mindestens vier Wochen durchgehend, und bei diesen Übungen ging es in den letzten drei Trainings nicht weiter: {names.slice(0, 5).join(', ')}{names.length > 5 ? ` und ${names.length - 5} weitere` : ''}. Eine Woche mit weniger Belastung kann helfen.</p><p className="leading-relaxed text-[var(--ink-2)] mt-3">Sieben Tage lang schlägt RØK etwa 15 Prozent weniger Gewicht vor und lässt bei Übungen ab drei Sätzen einen weg. Dein Plan bleibt gleich, und du kannst alles ändern. Bei Schmerzen frag bitte eine Ärztin oder einen Arzt.</p><div className="grid gap-2 mt-5"><Btn onClick={() => { setOpen(false); void patchSettings({ deload: deloadWeek(), deloadAsked: Date.now() }); toast('Leichte Woche beginnt heute') }}>Heute beginnen</Btn><Btn kind="soft" onClick={() => { setOpen(false); void patchSettings({ deloadAsked: Date.now() }) }}>Nicht jetzt</Btn></div></Sheet>}</>
}
/** Kurze Begrüßung aus dem Vornamen im Profil, morgens und abends leicht angepasst */
export function hello(name: string, h = new Date().getHours()) {
  const n = name.trim().split(/\s+/)[0]?.toLocaleLowerCase('de') ?? ''; if (!n) return 'hello :)'
  const w = n.length > 12 ? 'hello' : h >= 5 && h < 10 ? 'good morning' : h >= 18 || h < 4 ? 'good evening' : 'hello'
  return `${w}, ${n} :)`
}
function LiveClock({ s }: { s: Session }) { const now = useNow(); return <p className="mono text-[28px] mt-4">{hms(elapsed(s, now))}</p> }
type DayState = 'done' | 'open' | 'moved' | 'missed' | 'rest'
const dayState = (p: PlanEntry): DayState => { const s = p.rest ? 'rest' : planState(p); return s === 'open' && p.movedFrom ? 'moved' : s }
const STATE: Record<DayState, string> = { done: 'erledigt', open: 'geplant', moved: 'verschoben', missed: 'nicht gemacht', rest: '' }
/** Erledigt: gefüllt. Geplant: Kontur. Verschoben: Kontur mit Punkt. Nicht gemacht: blass. */
function Bead({ c, st }: { c: string; st: string }) {
  const b = `color-mix(in srgb, ${c} 74%, #e9e8e1)`
  return <span className="w-[7px] h-[24px] rounded-full grid place-items-center" style={st === 'rest' ? { height: 3, width: 9, background: 'rgba(233,232,225,.4)' } : st === 'done' ? { background: b, transition: 'background-color .2s, opacity .2s' } : { boxShadow: `inset 0 0 0 1.5px ${b}`, opacity: st === 'missed' ? 0.42 : 1, borderRadius: 99 }}>{st === 'moved' && <span className="w-[3px] h-[3px] rounded-full" style={{ background: b }} />}</span>
}
/** Vorschau für den gewählten Tag. Immer nur eine Hauptaktion. */
function DayCard({ day, today }: { day: string; today: string }) {
  const d = useData(); const list = d.plan.filter(p => p.date === day).sort((a, b) => a.order - b.order); const work = list.filter(p => !p.rest); const [idx, setIdx] = useState<string | null>(null)
  const free = [...d.sessions.filter(x => dayKey(x.startedAt) === day && !list.some(q => q.sessionId === x.id)).map(x => ({ id: x.id, name: x.name, color: x.color, sport: 'strength', s: x, a: undefined })), ...d.activities.filter(x => x.day === day && !list.some(q => q.activityId === x.id)).map(x => ({ id: x.id, name: x.name, color: x.sport === 'ride' ? '#6E7F9A' : '#82988B', sport: x.sport, s: undefined, a: x }))]
  const items = [...work.map(p => ({ id: p.id, name: p.name, color: p.color, sport: p.sport as string, p, s: d.sessions.find(x => x.id === p.sessionId), a: d.activities.find(x => x.id === p.activityId) })), ...free.map(f => ({ ...f, p: undefined as PlanEntry | undefined }))]
  const cur = items.find(x => x.id === idx) ?? items.find(x => x.p && planState(x.p) !== 'done') ?? items[0]; const isToday = day === today; const pause = inBreak(d.breaks, day)
  if (!cur) { const n = d.plan.filter(p => p.date > today && !p.rest && planState(p) === 'open').sort((a, b) => a.date.localeCompare(b.date))[0]; const past = day < today
    return <Card className="px-5 py-6"><h1 className="text-[40px] leading-none font-medium tracking-[-.045em]">{list.some(p => p.rest) || pause ? 'Ruhetag.' : 'Frei.'}</h1><p className="text-[var(--ink-2)] mt-3">{pause ? 'Du bist in einer geplanten Trainingspause.' : past ? 'An diesem Tag war nichts geplant.' : isToday && n ? `Als Nächstes: ${n.name} ${ago(n.date)}` : 'Für diesen Tag ist nichts geplant.'}</p><div className="flex gap-2 mt-5">{isToday ? <><Btn className="flex-1" onClick={() => go('/training')}>Training wählen</Btn><Btn kind="soft" onClick={() => go('/plan')}>Planen</Btn></> : <Btn kind="soft" className="flex-1" onClick={() => go(past ? '/log/neu' : '/plan')}>{past ? 'Training nachtragen' : 'Planen'}</Btn>}</div></Card> }
  const p = cur.p; const st = p ? dayState(p) : 'done'; const tpl = d.templates.find(t => t.id === p?.templateId) ?? d.routine(p?.templateId); const strength = cur.sport === 'strength' || !!tpl?.role; const goal = p?.endurance ?? tpl?.endurance; const own = strength || d.settings.trackEndurance
  const label = st === 'done' ? 'Erledigt' : st === 'moved' ? `Verschoben von ${DAYS2[(fromKey(p!.movedFrom!).getDay() + 6) % 7]}` : st === 'missed' ? 'Nicht gemacht' : isToday ? 'Heute' : 'Geplant'
  const start = () => startSession(d, { template: tpl, planId: p!.id, name: cur.name, color: cur.color })
  const today2 = async () => { const from = { date: p!.date, movedFrom: p!.movedFrom ?? null }; await moveEntry(p!.id, today); toast(`${cur.name} auf heute verschoben`, () => db.plan.update(p!.id, from)) }
  return <Card><div className="photo h-[176px] rounded-[25px] rounded-b-[16px]" style={photo(cur.sport, cur.name, cur.color)}><div className="flex justify-between items-start p-5"><span className="text-[15px] flex items-center gap-2">{st === 'done' && <Check size={17} strokeWidth={2.2} />}{label}</span><SportIcon sport={cur.sport} size={25} /></div></div>
    <div className="px-5 pb-5 -mt-8 relative z-10"><h1 className="text-[clamp(38px,13.6vw,54px)] leading-[.95] font-medium tracking-[-.05em] break-words">{cur.name}.</h1>
      {st === 'done' ? <p className="text-[17px] mt-3">{cur.a ? actualText(cur.a) : cur.s ? `${hm(cur.s.duration)} h, ${plural(sessionStats(cur.s).work, 'Satz', 'Sätze')}` : 'Im Trainingsbuch'}</p> : <><p className="text-[17px] mt-3">{strength ? tpl?.desc || tpl?.muscles.join(', ') : targetText(goal) || tpl?.desc || 'Ohne feste Vorgabe'}</p>{strength && tpl && <p className="sub mt-1 text-[14px]">{tpl.sport === 'strength' ? `${plural(tpl.items.reduce((n, i) => n + i.sets.filter(x => x.type !== 'W').length, 0), 'Satz', 'Sätze')}, ` : ''}{describe(tpl, d)}</p>}{!strength && tpl?.desc && targetText(goal) && <p className="sub mt-1 text-[14px]">{tpl.desc}</p>}</>}
      {st === 'done' && goal && cur.a && targetText(goal) && <p className="sub mt-1 text-[14px]">Geplant: {targetText(goal)}</p>}
      <div className="flex gap-2 mt-5">{st === 'done' ? <Btn kind="soft" className="flex-1" onClick={() => go(cur.a ? `/aktivitaet/${cur.a.id}` : `/log/${cur.s?.id}`)} disabled={!cur.a && !cur.s}>Ansehen</Btn>
        : !own ? isToday ? <span className="flex items-center gap-2.5 min-h-[44px] text-[var(--ink-2)]"><Watch size={18} strokeWidth={1.6} />Auf Garmin aufzeichnen</span> : <Btn kind="soft" className="flex-1" onClick={today2}>Auf heute verschieben</Btn>
          : <><Btn className="flex-1" onClick={isToday ? start : today2}>{isToday ? 'Training starten' : st === 'missed' ? 'Heute nachholen' : 'Auf heute vorziehen'}</Btn>{tpl && <Btn kind="soft" onClick={() => go(tpl.role ? `/routine/${tpl.id}?plan=${p!.id}` : `/vorlage/${tpl.id}?plan=${p!.id}`)}>Vorschau</Btn>}</>}</div>
      {items.length > 1 && <div className="mt-4 -mb-1 flex flex-wrap gap-x-5 gap-y-1">{items.filter(x => x !== cur).map(x => <button key={x.id} className="link flex items-center gap-2" onClick={() => setIdx(x.id)}><Bead c={x.color} st={x.p ? dayState(x.p) : 'done'} />{x.name}</button>)}</div>}</div></Card>
}
/** Dezenter Hinweis auf einen neuen Rückblick. Verschwindet nach dem Ansehen. */
function RecapHint() {
  const d = useData(); const r = useMemo(() => freshRecap(d), [d]); if (!r) return null
  return <button className="press w-full flex items-center gap-3 text-left mt-4 px-1 min-h-[44px]" onClick={() => go(`/rueckblick/${r.key}`)}><span className="w-[7px] h-[7px] rounded-full bg-[var(--sand-ink)]" /><span className="flex-1">{r.hint}</span><ChevronRight size={17} strokeWidth={1.6} className="opacity-55" /></button>
}
