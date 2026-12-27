import { useEffect, useMemo, useState } from 'react'
import { Play, Plus } from 'lucide-react'
import { db } from '../lib/db'
import { dayKey, isoWeek, plural, uid } from '../lib/format'
import { store } from '../lib/signal'
import { Btn, Sheet } from '../ui/kit'
import { startSession } from '../ui/parts'
import { go, useStore } from '../ui/store'
import { dailyMix, fit, type PDay, type Run } from './model'
import { ORIGINALS } from './originals'
import { call, type Feed, type NetCard } from './net'
import { cardOf, dayMin, itemsFor, mayMix, netItem, planFor, progressOf, setCfg, socialOn, stepsOf, tasteOf, type Item, type Studio } from './store'
import { artOf, CoverArt, Frame, Rail, Sect, Tile, type Art } from './ui'

export const runArt = (r: Run, s: Studio): Art => { const i = s.items.get(r.ref) ?? [...s.items.values()].find(x => x.origin?.id === r.ref); const c = r.cover ? s.covers.get(r.cover) : null; return c ? { cover: c.doc, key: `${c.id}:${c.updatedAt ?? 0}`, name: r.name } : r.pic ? { pic: r.pic, key: r.id, name: r.name } : i ? { ...artOf(i), name: r.name } : { key: r.id, name: r.name, sub: r.doc.desc, color: r.doc.color } }
/** Nächste Einheit eines laufenden Programms beginnen. Es ist eine gewöhnliche Vorlage. */
export async function startNext(s: Studio, r: Run, day: PDay) { const t = await db.templates.get(r.tpl[day.id]); if (t) return startSession(s.d, { template: t, planId: planFor(s.d, t.id) }); return startDay(s, { doc: r.doc } as Item, day) }
/** Einzelne Einheit ohne Programm. Sie steht danach ganz normal im Trainingsbuch. */
export const startDay = (s: Studio, i: Pick<Item, 'doc'>, day: PDay) => { const b = { id: uid(), name: day.name, color: i.doc.color, desc: i.doc.name, muscles: [], order: 0 }; return startSession(s.d, { template: day.steps ? { ...b, sport: 'other', items: [], role: 'mob', steps: stepsOf(day) } : { ...b, sport: 'strength', items: itemsFor(day, i.doc, 1), warmId: day.warm ?? null, coolId: day.cool ?? null } }) }

const feed = store<Feed | null>(null); let asked = 0
export const dropFeed = () => { feed.set(null); asked = 0 }
/** Gemeinschaft auf der Startseite, höchstens alle fünf Minuten */
function useFeed(s: Studio) { const f = useStore(feed); const on = socialOn(s.d.settings); useEffect(() => { if (!on || Date.now() - asked < 3e5) return; asked = Date.now(); void db.meta.get('studio:feed').then(c => { if (c && !feed.get()) feed.set(c.value as Feed) }); void call<Feed>(s.d.settings, 'feed').then(x => { feed.set(x); void db.meta.put({ id: 'studio:feed', value: x }) }, () => { asked = 0 }) }, [on]); return on ? f : null } // eslint-disable-line react-hooks/exhaustive-deps

interface Hit { id: string; why: string }
/** Auswahl des Tages: einmal am Tag bestimmt und gemerkt, damit sie sich bis Mitternacht nicht ändert */
function useMix(s: Studio, not: string) {
  const on = mayMix(s.cfg); const day = dayKey(); const [v, set] = useState<{ mix: Hit[]; made: Hit[] } | null>(null)
  useEffect(() => {
    if (!on || !s.ready) { set(null); return } let live = true
    void (async () => { const o = (await db.meta.get('studio:mix'))?.value as { day: string; mix: Hit[]; made: Hit[] } | undefined; if (o?.day === day) { if (live) set(o); return }
      const cards = [...s.items.values()].filter(i => (i.kind === 'original' || i.kind === 'drop') && i.doc.days.length && i.id !== not).map(i => cardOf(i.id, i.doc, s.get)); const t = tasteOf(s); const mix = dailyMix(cards, day, s.d.settings.name, t, 4).map(x => ({ id: x.c.id, why: x.why })); const made = cards.filter(c => !mix.some(m => m.id === c.id) && !t.done.has(c.id)).map(c => ({ id: c.id, ...fit(c, t) })).filter(c => c.s > 0.8 && c.why).sort((a, b) => b.s - a.s).slice(0, 6).map(({ id, why }) => ({ id, why }))
      const n = { day, mix, made }; await db.meta.put({ id: 'studio:mix', value: n }); if (live) set(n) })(); return () => { live = false }
  }, [on, day, s.ready]); return v // eslint-disable-line react-hooks/exhaustive-deps
}
const facts = (i: Item) => { const n = i.doc.days.length; return `${plural(i.doc.weeks, 'Woche', 'Wochen')}, ${n || i.net?.info.days || 0}× pro Woche` }

export default function StudioHome({ s }: { s: Studio }) {
  const f = useFeed(s); const [quick, setQuick] = useState<{ i: Item; day: PDay } | null>(null); const today = dayKey()
  const fresh = [...s.items.values()].filter(i => i.kind === 'drop' && Date.now() - (i.at ?? 0) < 45 * 864e5).sort((a, b) => b.at! - a.at!); const week = isoWeek(today); const hero = fresh.find(i => Date.now() - i.at! < 14 * 864e5) ?? s.items.get(ORIGINALS[(week.year * 53 + week.week) % ORIGINALS.length].id)!
  const mix = useMix(s, hero.id); const on = s.runs.filter(r => r.status === 'on').sort((a, b) => b.at - a.at)
  const short = useMemo(() => { const l = [...s.items.values()].filter(i => i.kind === 'original' || i.kind === 'drop').flatMap(i => i.doc.days.map(day => ({ i, day, min: dayMin(day) }))).filter(x => x.min <= 40).sort((a, b) => a.min - b.min); const seen = new Map<string, number>(); return l.filter(x => { const n = seen.get(x.i.id) ?? 0; seen.set(x.i.id, n + 1); return n < 2 }).slice(0, 6) }, [s.items])
  const by = (l: NetCard[]) => l.map(netItem); const known = (x: { ref: string; card: NetCard | null }) => s.items.get(x.ref) ?? (x.card ? netItem(x.card) : null); const news = [...fresh.filter(i => i !== hero), ...by(f?.new ?? [])]
  const top = (f?.top ?? []).flatMap(x => { const i = known(x); return i ? [{ i, n: x.n }] : [] }); const pals = (f?.friends ?? []).flatMap(x => { const i = known(x); return i ? [{ i, by: x.by }] : [] }); const picks = (l?: Hit[]) => (l ?? []).flatMap(p => { const i = s.items.get(p.id); return i ? [{ i, why: p.why }] : [] })
  const drop = s.drops[0]
  return <Frame tab="">
    <button className="press block w-full text-left" aria-label={hero.doc.name} onClick={() => go(`/studio/p/${hero.id}`)}><div className="st-bleed"><CoverArt a={artOf(hero)} w={1080} now className="!rounded-none" /></div><span className="block mt-3.5 text-[17px] leading-snug tracking-[-.015em]">{hero.doc.desc}</span><span className="sub block mt-1">{hero.by}, {facts(hero)}</span></button>
    {!!on.length && <Sect title="Weiter"><div className="st-list">{on.map(r => { const p = progressOf(r, s.d); return <div key={r.id} className="flex items-center gap-3 py-3"><button className="press flex items-center gap-3.5 flex-1 min-w-0 text-left" onClick={() => go(`/studio/p/${r.ref}`)}><CoverArt a={runArt(r, s)} className="w-[68px] shrink-0" w={360} now /><span className="min-w-0 flex-1"><span className="block text-[17px] font-medium tracking-[-.02em] truncate">{p.next?.day.name ?? r.name}</span><span className="sub block truncate">{r.name}, Woche {p.week}</span><span className="block h-[2px] mt-2.5 bg-white/15"><span className="block h-full bg-[var(--ink)]" style={{ width: `${(p.done / p.total) * 100}%` }} /></span><span className="sub block mt-1.5">{p.done} von {p.total}</span></span></button>{p.next && <button className="press w-12 h-12 rounded-full grid place-items-center bg-[#e4e3da] text-[#171a16] shrink-0" aria-label={`${p.next.day.name} starten`} onClick={() => void startNext(s, r, p.next!.day)}><Play size={18} fill="currentColor" strokeWidth={0} className="ml-0.5" /></button>}</div> })}</div></Sect>}
    {!!mix?.mix.length && <Sect title="Daily Mix"><div className="grid grid-cols-2 gap-x-3 gap-y-5">{picks(mix.mix).map(({ i, why }) => <Tile key={i.id} i={i} w={0} line={why || facts(i)} />)}</div></Sect>}
    {!!mix?.made.length && <Sect title="Für dich"><Rail>{picks(mix.made).map(({ i, why }) => <Tile key={i.id} i={i} w={196} line={why} />)}</Rail></Sect>}
    {!!news.length && <Sect title="Neu erschienen"><Rail>{news.map(i => <Tile key={i.id} i={i} w={164} line={i.by} />)}</Rail></Sect>}
    {!!f?.follow.length && <Sect title="Von Profilen, denen du folgst"><Rail>{by(f.follow).map(i => <Tile key={i.id} i={i} w={164} line={i.by} />)}</Rail></Sect>}
    {!!pals.length && <Sect title="Von Freunden gespeichert"><Rail>{pals.map(({ i, by: b }) => <Tile key={i.id} i={i} w={164} line={b.length > 2 ? `${b[0]} und ${b.length - 1} weitere` : b.join(' und ')} />)}</Rail></Sect>}
    <Sect title="Kurze Einheiten"><div className="st-list">{short.map(x => <button key={x.i.id + x.day.id} className="st-line press" onClick={() => setQuick(x)}><span className="text-[31px] leading-none font-medium tracking-[-.05em] w-[58px]">{x.min}</span><span className="flex-1 min-w-0"><span className="block text-[16px] truncate">{x.day.name}</span><span className="sub block truncate">{x.day.focus || x.i.doc.desc}</span></span><span className="sub shrink-0">{x.i.doc.name}</span></button>)}</div><p className="sub mt-2.5">Minuten samt Warm-up</p></Sect>
    <Sect title="RØK Originals"><Rail>{ORIGINALS.map(o => s.items.get(o.id)!).filter(i => i !== hero).map(i => <Tile key={i.id} i={i} w={212} line={facts(i)} />)}</Rail></Sect>
    {!!top.length && <Sect title="Beliebt"><div className="st-list">{top.slice(0, 6).map(({ i, n }) => <button key={i.id} className="st-line press" onClick={() => go(`/studio/p/${i.id}`)}><CoverArt a={artOf(i)} className="w-12 shrink-0" /><span className="flex-1 min-w-0"><span className="block truncate">{i.doc.name}</span><span className="sub block truncate">{i.by}</span></span><span className="sub shrink-0">{plural(n, 'Person', 'Personen')}</span></button>)}</div><p className="sub mt-2.5">Begonnen oder gespeichert in den letzten 60 Tagen</p></Sect>}
    {drop && <Sect title="Drops"><button className="press block w-full text-left" onClick={() => go('/studio/drops')}><span className="block text-[17px]">{drop.title}</span>{drop.text && <span className="sub block mt-1 line-clamp-2">{drop.text}</span>}</button></Sect>}
    <div className="st-list mt-10"><button className="st-line press" onClick={() => go('/studio/neu')}><Plus size={19} strokeWidth={1.6} /><span>Eigenes Programm</span></button><button className="st-line press" onClick={() => go('/studio/cover/neu')}><Plus size={19} strokeWidth={1.6} /><span>Eigenes Cover</span></button>{!mayMix(s.cfg) && <button className="st-line press" onClick={async () => { if (await (await import('../ui/consent')).need('training')) await setCfg({ mix: true }) }}><Plus size={19} strokeWidth={1.6} /><span><span className="block">Auswahl nach deinem Training</span><span className="sub">Rechnet nur auf diesem Gerät</span></span></button>}</div>
    {quick && <Sheet title={quick.day.name} sub={`${quick.i.doc.name}, etwa ${dayMin(quick.day)} min`} onClose={() => setQuick(null)} footer={<Btn className="w-full" onClick={() => { const q = quick; setQuick(null); void startDay(s, q.i, q.day) }}><Play size={16} fill="currentColor" strokeWidth={0} />Jetzt starten</Btn>}><Units day={quick.day} s={s} /><button className="link mt-2" onClick={() => go(`/studio/p/${quick.i.id}`)}>Ganzes Programm ansehen</button></Sheet>}
  </Frame>
}
/** Übungen einer Einheit als schlichte Liste */
export function Units({ day, s, open }: { day: PDay; s: Studio; open?: boolean }) {
  const nm = (id: string, d?: { de: string }) => s.get(id)?.de ?? d?.de ?? 'Übung'
  if (day.steps) return <div className="grid gap-1.5 py-1">{stepsOf(day).map(x => <div key={x.id} className="flex justify-between gap-4"><span className="min-w-0 truncate">{x.name}</span><span className="mono text-[14px] text-[var(--ink-2)] shrink-0">{x.mode === 'time' ? `${x.sec} s` : `${x.reps ?? ''}`}{x.side ? ' je Seite' : ''}</span></div>)}</div>
  return <div className="grid gap-2 py-1">{day.items.map((x, k) => <button key={x.ex + k} disabled={!open || !s.d.exercises.has(x.ex)} className="flex justify-between gap-4 text-left !opacity-100" onClick={() => go(`/uebung/${x.ex}`)}><span className="min-w-0"><span className="block truncate">{nm(x.ex, x.def)}</span>{(x.note || (x.ss && day.items[k + 1]?.ss === x.ss)) && <span className="sub block">{[x.ss && day.items[k + 1]?.ss === x.ss ? 'Supersatz' : '', x.note].filter(Boolean).join(', ')}</span>}</span><span className="mono text-[14px] text-[var(--ink-2)] shrink-0">{x.sets} × {x.sec ? `${x.sec} s` : x.lo === x.hi ? x.hi : `${x.lo}–${x.hi}`}</span></button>)}</div>
}
