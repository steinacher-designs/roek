import { useEffect, useMemo, useState } from 'react'
import { BookOpen, CalendarPlus, Camera, Disc3, FileUp, Menu, Percent, Play, Plus, Repeat } from 'lucide-react'
import { useData } from '../lib/data'
import { useActive } from '../lib/active'
import { elapsed } from '../lib/calc'
import { planState, records, streak, summarize } from '../lib/stats'
import { addDays, ago, dateLong, dayKey, DAYS2, hm, hms, isoWeek, kg, num, plural, weekStart } from '../lib/format'
import { inBreak } from '../lib/stats'
import { benchValue, fmtBench, lowerIsBetter, milestones } from '../lib/awards'
import { materialize } from '../lib/plan'
import { Btn, Card, Header, Page, Row, Rows, Sheet } from '../ui/kit'
import { DEMO, go, useNow } from '../ui/store'
import { SportIcon, Wordmark } from '../ui/brand'
import { describe, photo, startSession } from '../ui/parts'
import { PercentSheet, PlateSheet } from '../ui/tools'

export const DASH: [string, string][] = [['sessions', 'Einheiten'], ['time', 'Trainingszeit'], ['km', 'Ausdauer in km'], ['volume', 'Arbeitsvolumen'], ['strength', 'Krafttrainings'], ['endurance', 'Ausdauereinheiten'], ['streak', 'Serie voller Wochen'], ['weight', 'Körpergewicht'], ['last', 'Letztes Training'], ['goal', 'Nächstes Ziel'], ['record', 'Letzter Rekord']]
const FIG = ['sessions', 'time', 'km', 'volume', 'strength', 'endurance', 'streak', 'weight']

export default function Home() {
  const d = useData(); const s = useActive(); const now = useNow(); const today = dayKey(); const mon = weekStart(today); const [menu, setMenu] = useState(false); const [tool, setTool] = useState<'pct' | 'plates' | null>(null)
  useEffect(() => { void materialize(mon, addDays(mon, 6)) }, [mon])
  const sum = useMemo(() => summarize(d.sessions, d.activities, mon, addDays(mon, 6), d.settings.bwVolume), [d.sessions, d.activities, mon, d.settings.bwVolume]); const goal = d.goal(mon)
  const todays = d.plan.filter(p => p.date === today).sort((a, b) => a.order - b.order); const next = todays.find(p => !p.rest && planState(p) !== 'done'); const tpl = next?.templateId ? d.templates.find(t => t.id === next.templateId) : undefined
  const allDone = todays.some(p => planState(p) === 'done') && !next; const pr = useMemo(() => records(d.sessions).pop(), [d.sessions]); const cw = isoWeek(today).week
  const lastS = [...d.sessions].sort((a, b) => b.startedAt - a.startedAt)[0]; const lastA = [...d.activities].sort((a, b) => b.startedAt - a.startedAt)[0]; const last = !lastA || (lastS && lastS.startedAt > lastA.startedAt) ? lastS : lastA
  const nextGoal = useMemo(() => { const f = { ...d, weekGoal: d.goal }; const c = d.benchmarks.map(b => { const v = benchValue(b, f); const low = lowerIsBetter(b); const m = milestones(b, low ? 0 : v ?? 0).find(x => (v == null ? true : low ? v > x : v < x)); return m == null ? null : { b, v, m, p: v == null ? 0 : low ? m / v : v / m } }).filter(x => !!x); return c.sort((a, b) => b!.p - a!.p)[0] }, [d])
  const show = d.settings.dashboard; const fig: Record<string, [string, string]> = {
    sessions: [`${sum.total}/${goal}`, 'Einheiten'], time: [hm(sum.time), 'h Trainingszeit'], km: [num(sum.km, 1), 'km Ausdauer'], volume: [num(sum.volume / 1000, 1), 't Volumen'], strength: [String(sum.strength), 'Kraft'], endurance: [String(sum.endurance), 'Ausdauer'],
    streak: [String(show.includes('streak') ? streak(d.sessions, d.activities, d.breaks, d.goal) : 0), 'Wochen Serie'], weight: [d.bodyWeight ? kg(d.bodyWeight) : '–', 'Körpergewicht'],
  }
  const figs = show.filter(k => FIG.includes(k)); const lines = show.filter(k => ['last', 'goal', 'record'].includes(k))
  const run = (f: () => void) => { setMenu(false); f() }
  return <Page docked={!!s}>
    <Header left={<button className="pill press" aria-label="Menü" onClick={() => setMenu(true)}><Menu size={20} strokeWidth={1.6} /></button>} title={<Wordmark height={18} />} right={<button className="pill press !px-4 gap-1.5" onClick={() => go('/plan')} aria-label={`Kalenderwoche ${cw}, ${sum.total} von ${goal} Einheiten`}><span className="font-medium">{sum.total}/{goal}</span><span className="text-[var(--ink-2)]">KW {cw}</span></button>} />
    <p className="text-[17px] text-[var(--ink-2)] mt-1 ml-1">{dateLong(today)}</p>{DEMO && <p className="sub ml-1 mt-1">Demo mit Beispieldaten. Deine echten Trainings gehören in die installierte App.</p>}
    <div className="grid grid-cols-7 mt-5 mb-6" role="list" aria-label="Diese Woche">{Array.from({ length: 7 }, (_, i) => addDays(mon, i)).map((k, i) => {
      const p = d.plan.filter(x => x.date === k); const extra = [...d.sessions.filter(x => dayKey(x.startedAt) === k && !p.some(q => q.sessionId === x.id)).map(x => x.color), ...d.activities.filter(x => x.day === k && !p.some(q => q.activityId === x.id)).map(() => '#82988B')]; const t = k === today
      return <button key={k} role="listitem" className="press flex flex-col items-center gap-2 py-2.5 rounded-[20px]" style={t ? { background: 'rgba(233,232,225,.085)' } : undefined} onClick={() => go('/plan')} aria-label={`${DAYS2[i]}, ${p.map(x => `${x.name}${planState(x) === 'done' ? ' erledigt' : ''}`).join(', ') || 'frei'}`}><span className={`text-[13px] ${t ? '' : 'text-[var(--ink-3)]'}`}>{DAYS2[i]}</span><span className="flex gap-[3px] h-[26px] items-center">{!p.length && !extra.length ? <span className="w-[3px] h-[3px] rounded-full bg-white/30" /> : <>{p.map(x => <Bead key={x.id} c={x.color} st={x.rest ? 'rest' : planState(x)} />)}{extra.map((c, n) => <Bead key={n} c={c} st="done" />)}</>}</span></button> })}</div>

    {s ? <Card><div className="photo rounded-[25px] rounded-b-[16px] px-5 pt-5 pb-14" style={photo(s.sport, s.name, s.color)}><span className="text-[15px]">{s.pausedAt ? 'Pausiert' : 'Läuft gerade'}</span></div><div className="px-5 -mt-7 pb-5 relative z-10"><h1 className="text-[44px] leading-none font-medium tracking-[-.045em]">{s.name}.</h1><p className="mono text-[28px] mt-4">{hms(elapsed(s, now))}</p><Btn className="w-full mt-5" onClick={() => go('/session')}><Play size={16} fill="currentColor" strokeWidth={0} />Training fortsetzen</Btn></div></Card>
      : next ? <Card><div className="photo h-[176px] rounded-[25px] rounded-b-[16px]" style={photo(next.sport, next.name, next.color)}><div className="flex justify-between items-start p-5"><span className="text-[15px]">Heute{todays.length > 1 ? `, ${todays.filter(p => planState(p) === 'done').length + 1}. von ${todays.length}` : ''}</span><SportIcon sport={next.sport} size={25} /></div></div>
        <div className="px-5 pb-5 -mt-8 relative z-10"><h1 className="text-[54px] leading-[.95] font-medium tracking-[-.05em] break-words">{next.name}.</h1><p className="text-[17px] mt-3">{tpl?.desc || tpl?.muscles.join(', ')}</p>{tpl && <p className="sub mt-1 text-[14px]">{tpl.sport === 'strength' ? `${plural(tpl.items.reduce((n, i) => n + i.sets.filter(x => x.type !== 'W').length, 0), 'Satz', 'Sätze')}, ` : ''}{describe(tpl, d)}</p>}
          <div className="flex gap-2 mt-5"><Btn className="flex-1" onClick={() => startSession(d, { template: tpl, planId: next.id, name: next.name, color: next.color })}>Training starten</Btn>{tpl && <Btn kind="soft" onClick={() => go(`/vorlage/${tpl.id}?plan=${next.id}`)}>Vorschau</Btn>}</div></div></Card>
        : <Card className="px-5 py-6"><h1 className="text-[40px] leading-none font-medium tracking-[-.045em]">{allDone ? 'Erledigt.' : todays.some(p => p.rest) || inBreak(d.breaks, today) ? 'Ruhetag.' : 'Frei.'}</h1><p className="text-[var(--ink-2)] mt-3">{allDone ? 'Für heute ist alles im Trainingsbuch.' : inBreak(d.breaks, today) ? 'Du bist in einer geplanten Trainingspause.' : d.plan.length ? `Als Nächstes: ${(() => { const n = d.plan.filter(p => p.date > today && !p.rest && planState(p) === 'open').sort((a, b) => a.date.localeCompare(b.date))[0]; return n ? `${n.name} ${ago(n.date)}` : 'noch nichts geplant' })()}` : 'Für heute ist nichts geplant.'}</p><div className="flex gap-2 mt-5"><Btn className="flex-1" onClick={() => go('/training')}>Training wählen</Btn><Btn kind="soft" onClick={() => go('/plan')}>Planen</Btn></div></Card>}

    {!!figs.length && <div className="mt-7 grid gap-x-4 gap-y-6 px-1" style={{ gridTemplateColumns: `repeat(${Math.min(3, figs.length)}, 1fr)` }}>{figs.map(k => <div key={k}><div className="text-[27px] leading-none tracking-[-.04em] font-medium">{fig[k][0]}</div><div className="sub mt-1.5">{fig[k][1]}</div></div>)}</div>}
    {!!lines.length && <Rows className="mt-7">{lines.map(k => k === 'last' ? last ? <Row key={k} label={last.name} sub={`Letztes Training, ${ago(last.startedAt)}`} value={`${hm(last.duration)} h`} chevron onClick={() => go('exercises' in last ? `/log/${last.id}` : `/aktivitaet/${last.id}`)} /> : <Row key={k} label="Noch kein Training" sub="Dein erstes erscheint hier" />
      : k === 'goal' ? nextGoal ? <Row key={k} label={`${nextGoal.b.name}, ${fmtBench(nextGoal.b, nextGoal.m)}`} sub={nextGoal.v == null ? 'Nächstes Ziel' : `Nächstes Ziel, aktuell ${fmtBench(nextGoal.b, nextGoal.v)}`} chevron onClick={() => go('/auszeichnungen/ziele')} /> : <Row key={k} label="Ziel festlegen" sub="Zum Beispiel 100 kg Bankdrücken" onClick={() => go('/auszeichnungen/ziele')} />
        : pr ? <Row key={k} label={`${pr.name}, ${pr.kind === 'weight' ? kg(pr.value) : `${pr.value} Wdh.`}`} sub={`Letzter Rekord, ${ago(pr.at)}`} chevron onClick={() => go(`/uebung/${pr.exerciseId}`)} /> : null)}</Rows>}

    {menu && <Sheet title="Schnellzugriff" onClose={() => setMenu(false)}><div className="rows -mx-[18px]">
      <Row icon={<Plus size={19} strokeWidth={1.6} />} label="Freies Training starten" chevron={false} onClick={() => run(() => startSession(d, {}))} />
      {lastS && <Row icon={<Repeat size={18} strokeWidth={1.6} />} label="Letztes Training wiederholen" sub={`${lastS.name}, ${ago(lastS.startedAt)}`} chevron={false} onClick={() => run(() => startSession(d, { repeat: lastS }))} />}
      <Row icon={<CalendarPlus size={18} strokeWidth={1.6} />} label="Training nachtragen" chevron={false} onClick={() => run(() => go('/log/neu'))} />
      <Row icon={<SportIcon sport="run" size={20} />} label="Lauf oder Radfahrt eintragen" chevron={false} onClick={() => run(() => go('/aktivitaet/neu'))} />
      <Row icon={<Percent size={18} strokeWidth={1.6} />} label="Prozentrechner" chevron={false} onClick={() => run(() => setTool('pct'))} />
      <Row icon={<Disc3 size={18} strokeWidth={1.6} />} label="Scheibenrechner" chevron={false} onClick={() => run(() => setTool('plates'))} />
      <Row icon={<BookOpen size={18} strokeWidth={1.6} />} label="Trainingsbuch" chevron={false} onClick={() => run(() => go('/training/buch'))} />
      <Row icon={<Camera size={18} strokeWidth={1.6} />} label="Trainingsbuch scannen" chevron={false} onClick={() => run(() => go('/scanner'))} />
      <Row icon={<FileUp size={18} strokeWidth={1.6} />} label="Aktivitätsdatei importieren" sub="FIT, GPX oder TCX" chevron={false} onClick={() => run(() => go('/verbindungen'))} />
    </div></Sheet>}
    {tool === 'pct' && <PercentSheet onClose={() => setTool(null)} />}{tool === 'plates' && <PlateSheet onClose={() => setTool(null)} />}
  </Page>
}
/** Geplant: Kontur. Erledigt: gefüllt. Verpasst: blass. */
export function Bead({ c, st }: { c: string; st: string }) {
  const b = `color-mix(in srgb, ${c} 74%, #e9e8e1)`
  return <span className="w-[7px] h-[24px] rounded-full" style={st === 'rest' ? { height: 3, width: 9, background: 'rgba(233,232,225,.32)' } : st === 'done' ? { background: b } : { boxShadow: `inset 0 0 0 1.5px ${b}`, opacity: st === 'missed' ? 0.38 : 1 }} />
}
