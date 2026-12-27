import { useEffect, useState } from 'react'
import { digest, setRead, setShown, target, type Digest } from '../lib/news'
import { useData } from '../lib/data'
import { flag, remote } from '../lib/remote'
import { MORE, RELEASES, type Feature, type Release } from '../releases'
import { Btn, Card, Sheet } from './kit'
import { calm } from './motion'
import { asset, go, route, useStore } from './store'
import './news.css'

const day = (d: string) => new Date(`${d}T12:00`).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })
/** Wechselt durch Bilder der echten Oberfläche. Das neue blendet über dem alten ein. Fehlt eines, etwa offline, entfällt die Vorschau. */
function Shots({ f }: { f: Feature }) {
  const l = f.shots!; const [n, setN] = useState(0); const [off, setOff] = useState(false); const [k, setK] = useState(0); const ready = n >= l.length
  useEffect(() => { if (!ready || calm()) return; const t = setInterval(() => { if (!document.hidden) setK(x => x + 1) }, 2600); return () => clearInterval(t) }, [ready])
  if (off) return null; const cur = k % l.length; const old = k ? (k - 1) % l.length : -1
  return <div className="news-shots" data-on={ready || undefined} role="img" aria-label={`So sieht ${f.title} aus`}>{l.map((s, i) => <img key={s} src={asset(`news/${s}.webp`)} alt="" width={722} height={400} data-at={i === cur ? 'now' : i === old ? 'old' : undefined} onLoad={() => setN(x => x + 1)} onError={() => setOff(true)} />)}</div>
}
function Item({ f, shots, leave, i = 0 }: { f: Feature; shots?: boolean; leave?: () => void; i?: number }) {
  useStore(remote); const s = useData().settings; const way = target(f, s, flag as never); const to = way === route.get() ? null : way; const I = f.icon
  return <li className="news-item" style={{ '--i': i } as React.CSSProperties}><I size={21} strokeWidth={1.5} className="mt-0.5 shrink-0 opacity-85" aria-hidden /><div className="flex-1 min-w-0"><h3 className="font-medium text-[16px] tracking-[-.015em]">{f.title}</h3><p className="sub mt-0.5">{f.text}</p>{shots && !!f.shots?.length && <Shots f={f} />}{to && <button className="news-try press" aria-label={`${f.title} ausprobieren`} onClick={() => { leave?.(); go(to) }}>Ausprobieren</button>}</div></li>
}
const Small = ({ l, i }: { l: string[]; i: number }) => <li className="news-item" style={{ '--i': i } as React.CSSProperties}><MORE size={21} strokeWidth={1.5} className="mt-0.5 shrink-0 opacity-85" aria-hidden /><div className="flex-1 min-w-0"><h3 className="font-medium text-[16px] tracking-[-.015em]">Weitere Verbesserungen</h3>{l.map(t => <p key={t} className="sub mt-0.5">{t}</p>)}</div></li>

/** Öffnet sich nach einem Update genau einmal. Wegwischen genügt, gelesen ist es mit „Alles klar“ oder im Versionsverlauf. */
export function NewsSheet({ after, onClose }: { after: string; onClose: () => void }) {
  const [d] = useState<Digest | null>(() => digest(RELEASES, after)); useEffect(() => { void setShown(); if (!d) onClose() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  if (!d) return null
  const done = () => { void setRead(); onClose() }
  return <Sheet className="news" onClose={onClose} title={<><span className="news-meta"><span>RØK</span><span aria-hidden>/</span><span>VERSION {d.to}</span></span><span className="block text-[32px] leading-[1.1] font-medium tracking-[-.045em] mt-2">Was ist neu?</span></>} sub={d.count > 1 ? `${day(d.date)}, ${d.count} Versionen zusammengefasst` : day(d.date)} footer={<Btn className="w-full" onClick={done}>Alles klar</Btn>}>
    <ul className="news-list">{d.neu.map((f, i) => <Item key={f.title} f={f} shots leave={done} i={i} />)}{!!d.small.length && <Small l={d.small} i={d.neu.length} />}</ul>
    {d.more > 0 && <button className="news-try press ml-[37px] mt-1" onClick={() => { done(); go('/einstellungen/neuerungen') }}>Alle Neuerungen ansehen</button>}
  </Sheet>
}

/** Vollständiger Verlauf. Beim Öffnen gelten alle Versionen als gelesen, die Punkte bleiben für diesen Besuch stehen. */
export function NewsHistory({ isNew }: { isNew: (v: string) => boolean }) {
  useEffect(() => { void setRead() }, [])
  return <div className="grid gap-3">{RELEASES.map(r => <Entry key={r.v} r={r} dot={isNew(r.v)} />)}</div>
}
function Entry({ r, dot }: { r: Release; dot: boolean }) {
  return <Card className="px-[18px] py-5" data-testid="release"><div className="flex items-baseline gap-2.5"><h2 className="h3">Version {r.v}</h2>{dot && <i className="news-dot self-center" role="img" aria-label="Neu" />}<span className="sub ml-auto">{day(r.date)}</span></div>
    {!!r.neu?.length && <ul className="news-list mt-1.5">{r.neu.map(f => <Item key={f.title} f={f} />)}</ul>}
    {([['Verbesserungen', r.better], ['Fehlerbehebungen', r.fixed]] as const).map(([t, l]) => !!l?.length && <div key={t} className="mt-3 pl-[37px]"><h3 className="text-[14px] text-[var(--ink-2)]">{t}</h3>{l.map(x => <p key={x} className="sub mt-1">{x}</p>)}</div>)}</Card>
}
