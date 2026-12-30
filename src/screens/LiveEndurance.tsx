import { useEffect, useRef } from 'react'
import { ChevronDown, Flag, Pause, Play, Trash2 } from 'lucide-react'
import type { Activity, EnduranceTarget, Session } from '../lib/types'
import { active } from '../lib/active'
import { elapsed } from '../lib/calc'
import { clock, dayKey, hms, ms, uid } from '../lib/format'
import { db } from '../lib/db'
import { linkPlan } from '../lib/plan'
import { checkAwards, useData } from '../lib/data'
import { ask, confirmDelete, go, toast, useNow } from '../ui/store'
import { Btn, Card, Header, IconBtn, Page } from '../ui/kit'
import { SportIcon } from '../ui/brand'
import { LiveBurn } from '../ui/burn'
import { reveal } from '../ui/plaque'
import { beep } from '../lib/effects'

export interface Phase { name: string; from: number; to: number; hard: boolean; n?: number }
export function phases(iv: NonNullable<EnduranceTarget['intervals']>): Phase[] {
  const out: Phase[] = []; let t = 0; const push = (name: string, sec: number, hard = false, n?: number) => { if (sec > 0) { out.push({ name, from: t, to: t + sec, hard, n }); t += sec } }
  push('Einlaufen', iv.warm); for (let i = 1; i <= iv.reps; i++) { push(`Intervall ${i}`, iv.work, true, i); if (i < iv.reps) push('Trabpause', iv.rest) } push('Auslaufen', iv.cool)
  return out
}
export function LiveEndurance({ s }: { s: Session }) {
  const now = useNow(); const d = useData(); const t = elapsed(s, now); const iv = s.endurance?.intervals; const ph = iv ? phases(iv) : null; const cur = ph?.find(p => t >= p.from && t < p.to); const last = useRef(cur?.name)
  useEffect(() => { if (cur && last.current && last.current !== cur.name) { if (d.settings.haptics) navigator.vibrate?.([120, 60, 120]); if (d.settings.sound) beep() } last.current = cur?.name }, [cur, d.settings])
  const laps = s.laps ?? []; const lapStart = laps.length ? laps[laps.length - 1].at : 0
  const end = async () => {
    if ((await ask({ title: 'Einheit beenden?', text: 'Distanz und weitere Werte trägst du im nächsten Schritt ein.', actions: [{ label: 'Beenden', value: 'y', kind: 'main' }, { label: 'Weiter', value: 'n', kind: 'soft' }] })) !== 'y') return
    const x = active.get()!; const sec = Math.round(elapsed(x)); const cuts = [0, ...(x.laps ?? []).map(l => l.at), sec]
    const a: Activity = { id: uid(), sport: x.sport, name: x.name, startedAt: x.startedAt, day: dayKey(x.startedAt), duration: sec, distance: null, source: 'live', templateId: x.templateId, notes: x.notes, laps: (x.laps ?? []).length ? cuts.slice(1).map((c, i) => ({ duration: Math.round(c - cuts[i]), distance: 0 })).filter(l => l.duration > 0) : undefined }
    await db.activities.add(a); await active.discard(true); await db.activities.update(a.id, { planId: await linkPlan({ planId: x.planId, day: a.day, templateId: x.templateId, sport: x.sport, activityId: a.id }) })
    reveal.show(await checkAwards()); go(`/aktivitaet/${a.id}?bearbeiten`, true)
  }
  const target = [s.endurance?.km ? `${s.endurance.km} km` : null, s.endurance?.min && !iv ? `${s.endurance.min} min` : null].filter(Boolean).join(', ')
  return <Page docked>
    <Header left={<button className="pill press" aria-label="Minimieren" onClick={() => go('/')}><ChevronDown size={21} strokeWidth={1.7} /></button>} title={<span className="text-[21px] tracking-[-.03em]">{s.name}.</span>} right={<IconBtn label="Einheit verwerfen" className="pill" onClick={async () => { if (await confirmDelete('Einheit verwerfen?', 'Die Aufzeichnung wird gelöscht.', 'Verwerfen')) { await active.discard(); go('/training', true); toast('Einheit verworfen') } }}><Trash2 size={18} strokeWidth={1.6} /></IconBtn>} />
    <div className="pt-[7vh] text-center"><div className="flex justify-center opacity-70" style={{ color: s.color }}><SportIcon sport={s.sport} size={34} /></div><div className="mono text-[clamp(52px,17vw,76px)] leading-none mt-6 font-medium" role="timer">{hms(t)}</div><p className="sub mt-4">{s.pausedAt ? 'Pausiert' : target ? `Ziel ${target}` : 'Aufzeichnung läuft'}</p><p className="sub mt-1.5 min-h-[18px]"><LiveBurn s={s} prefix="Rund " /></p></div>
    {ph && <Card className="mt-9 px-5 py-4"><div className="flex justify-between items-baseline"><span className="h2">{cur?.name ?? 'Alle Abschnitte geschafft'}</span>{cur && <span className="mono text-[28px]" style={{ color: cur.hard ? 'var(--rust-ink)' : undefined }}>{ms(Math.ceil(cur.to - t))}</span>}</div><div className="flex gap-[3px] mt-4 h-2">{ph.map((p, i) => <span key={i} className="rounded-full overflow-hidden bg-white/10" style={{ flex: p.to - p.from }}><span className="block h-full" style={{ width: `${Math.min(100, Math.max(0, ((t - p.from) / (p.to - p.from)) * 100))}%`, background: p.hard ? 'var(--rust-ink)' : 'var(--accent)' }} /></span>)}</div>{cur && <p className="sub mt-3">Danach: {ph[ph.indexOf(cur) + 1]?.name ?? 'fertig'}</p>}</Card>}
    <div className="grid grid-cols-2 gap-2.5 mt-6"><button className="btn glass !rounded-full press" onClick={() => active.update(x => { x.laps = [...(x.laps ?? []), { at: elapsed(x) }] })} disabled={!!s.pausedAt}>Runde</button><button className="btn glass !rounded-full press" onClick={() => (s.pausedAt ? active.resume() : active.pause())}>{s.pausedAt ? <Play size={16} fill="currentColor" strokeWidth={0} /> : <Pause size={16} fill="currentColor" strokeWidth={0} />}{s.pausedAt ? 'Weiter' : 'Pause'}</button><Btn className="col-span-2" onClick={end}><Flag size={17} />Beenden</Btn></div>
    {!!laps.length && <div className="rows mt-6">{[...laps.map((l, i) => ({ n: i + 1, sec: l.at - (laps[i - 1]?.at ?? 0) })), { n: laps.length + 1, sec: t - lapStart }].reverse().map(l => <div className="row !min-h-[44px]" key={l.n}><span className="flex-1 sub">Runde {l.n}</span><span className="mono">{clock(l.sec)}</span></div>)}</div>}
  </Page>
}
