import { useState } from 'react'
import { dateFull, plural } from '../lib/format'
import { Empty, Header, Page } from '../ui/kit'
import { back, go, toast } from '../ui/store'
import type { Drop } from './drops'
import type { Cover } from './model'
import { putCover, newCollection, progressOf, type Studio } from './store'
import { uid } from '../lib/format'
import { CoverArt, Rail, Sect, Tile } from './ui'

/** Stand einer Challenge: Einheiten des genannten Programms innerhalb der Frist ab dem eigenen Start */
function standing(s: Studio, ref: string, days: number) { const r = s.runs.filter(x => x.ref === ref || x.origin?.id === ref).sort((a, b) => b.at - a.at)[0]; if (!r) return null; const end = r.at + days * 864e5; const n = progressOf(r, s.d).marks.flat().filter(m => m && m.at <= end).length; return { n, left: Math.ceil((end - Date.now()) / 864e5) } }
export default function DropsView({ s }: { s: Studio }) { return <Page docked><Header title="Drops" onBack={() => back('/studio')} />{!s.drops.length && <Empty title="Noch keine Veröffentlichung">Neue Programme und Cover von RØK erscheinen hier.</Empty>}{s.drops.map(d => <One key={d.id} d={d} s={s} />)}</Page> }
function One({ d, s }: { d: Drop; s: Studio }) {
  const c = d.doc.challenge; const st = c ? standing(s, c.ref, c.days) : null; const [all, setAll] = useState(false); const use = async (x: Cover, name: string) => { const id = uid(); await putCover(id, structuredClone(x), name); toast('Cover gespeichert'); go(`/studio/cover/${id}`) }
  return <article className="mb-14">{d.doc.cover && <div className="st-bleed mb-4"><CoverArt a={{ cover: d.doc.cover, key: `drop:${d.id}:${d.changed}`, name: d.title }} w={1080} className="!rounded-none" /></div>}<h1 className="h1">{d.title}</h1><p className="sub mt-1.5">{dateFull(new Date(d.at).getTime())}</p>
    {d.text && <div className="mt-4 text-[16px] leading-relaxed whitespace-pre-line text-[var(--ink-2)]">{d.text.length > 420 && !all ? `${d.text.slice(0, 380).trimEnd()} …` : d.text}</div>}{d.text.length > 420 && !all && <button className="link" onClick={() => setAll(true)}>Weiterlesen</button>}
    {c && <Sect title={c.title}><p className="text-[var(--ink-2)] leading-relaxed">{c.text}</p><button className="st-line press mt-2 border-y border-[var(--line)]" onClick={() => go(`/studio/p/${c.ref}`)}><span className="flex-1">{s.items.get(c.ref)?.doc.name ?? 'Programm ansehen'}</span><span className="sub">{st ? st.n >= c.units ? 'Geschafft' : `${st.n} von ${c.units}${st.left > 0 ? `, noch ${plural(st.left, 'Tag', 'Tage')}` : ', Frist vorbei'}` : `${plural(c.units, 'Einheit', 'Einheiten')} in ${plural(c.days, 'Tag', 'Tagen')}`}</span></button></Sect>}
    {!!d.doc.programs?.length && <Sect title="Programme"><Rail>{d.doc.programs.flatMap(p => { const i = s.items.get(p.id); return i ? [<Tile key={p.id} i={i} w={196} line={i.doc.desc} />] : [] })}</Rail></Sect>}
    {!!d.doc.covers?.length && <Sect title="Cover-Vorlagen"><Rail>{d.doc.covers.map((x, k) => <button key={k} className="press w-[148px] text-left" aria-label={`Cover ${x.name} verwenden`} onClick={() => void use(x.doc, x.name)}><CoverArt a={{ cover: x.doc, key: `dc:${d.id}:${k}:${d.changed}`, name: x.name }} /><span className="sub block mt-2">{x.name}</span></button>)}</Rail></Sect>}
    {!!d.doc.cols?.length && <Sect title="Sammlungen"><div className="st-list">{d.doc.cols.map((x, k) => { const have = s.cols.find(y => y.name === x.name); return <button key={k} className="st-line press" onClick={async () => { const n = have ?? await newCollection(x.name, x.desc, x.items); if (!have) toast('Sammlung übernommen'); go(`/studio/c/${n.id}`) }}><span className="flex-1 min-w-0"><span className="block">{x.name}</span><span className="sub block truncate">{x.desc}</span></span><span className="sub">{have ? 'Öffnen' : 'Übernehmen'}</span></button> })}</div></Sect>}</article>
}
