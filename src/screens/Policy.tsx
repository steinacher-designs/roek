import type { ReactNode } from 'react'
import text from '../../docs/DATENSCHUTZERKLAERUNG.md?raw'

/** Kleine Darstellung für die eine Datei: Überschriften, Absätze, Listen, Tabellen als Paare, Fettes, Verweise und markierte Lücken */
const inline = (t: string): ReactNode[] => t.split(/(\*\*[^*]+\*\*|【[^】]+】|<https?:[^>]+>)/).map((x, i) => x.startsWith('**') ? <strong key={i} className="font-medium">{x.slice(2, -2)}</strong> : x.startsWith('【') ? <mark key={i} className="rounded-[6px] px-1.5 py-0.5 text-[var(--sand-ink)]" style={{ background: 'rgba(200,170,120,.16)' }}>{x.slice(1, -1)}</mark> : x.startsWith('<') ? <a key={i} className="underline underline-offset-4 decoration-white/30 break-words" href={x.slice(1, -1)} target="_blank" rel="noreferrer">{x.slice(9, -1).replace(/\/$/, '')}</a> : x)
export default function Policy() {
  return <article className="grid gap-3 leading-relaxed text-[15.5px] pb-4">{text.trim().split(/\n{2,}/).map((b, i) => {
    if (b.startsWith('# ')) return null; if (b.startsWith('## ')) return <h2 key={i} className="h3 mt-5">{b.slice(3)}</h2>; const l = b.split('\n')
    if (b.startsWith('- ')) return <ul key={i} className="grid gap-2">{l.map((x, k) => <li key={k} className="flex gap-3"><span className="w-[5px] h-[5px] rounded-full bg-[var(--accent)] mt-[10px] shrink-0" /><span className="min-w-0">{inline(x.slice(2))}</span></li>)}</ul>
    if (b.startsWith('|')) { const r = l.map(x => x.split('|').slice(1, -1).map(y => y.trim())); return <div key={i} className="glass rows">{r.slice(2).map((x, k) => <div key={k} className="px-[18px] py-3.5"><p className="font-medium">{inline(x[0])}</p>{x.slice(1).map((y, n) => <p key={n} className="mt-1"><span className="sub">{r[0][n + 1]}: </span>{inline(y)}</p>)}</div>)}</div> }
    return <p key={i}>{inline(b)}</p> })}</article>
}
