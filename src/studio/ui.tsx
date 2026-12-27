import { useEffect, useRef, useState, type ReactNode } from 'react'
import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate'
import { Image as ImageIcon, Link2, SlidersHorizontal } from 'lucide-react'
import type { Exercise, Settings } from '../lib/types'
import { useData } from '../lib/data'
import { appUrl, explain } from '../lib/cloud'
import { shareFile } from '../lib/film'
import { Header, Page, Row, Sheet } from '../ui/kit'
import { DEMO, go, toast } from '../ui/store'
import { cleanDoc, withDefs, type Collection, type Cover, type Doc } from './model'
import { CH, CW, deep, ownPhoto, palette, render, STYLES, thumb, thumbNow } from './cover'
import { picUrl } from './net'
import { socialOn, type Item, type Studio } from './store'

/** Ohne eigenes Cover entsteht ein schlichtes aus Name und Farbe */
export const autoCover = (name: string, sub: string, color: string): Cover => { const c = STYLES.find(s => s.id === 'swiss')!.make(name, sub); return { ...c, bg: color } }
export interface Art { cover?: Cover | null; pic?: string | null; path?: string | null; key: string; name: string; sub?: string; color?: string; /** Ohne eigenes Cover: die ersten vier Inhalte */ tiles?: Art[] }
export const artOf = (i: Item): Art => ({ cover: i.cover, pic: i.pic, path: i.path, key: i.key, name: i.doc.name, sub: i.doc.desc, color: i.doc.color })
/** Bildadresse eines Covers, erst wenn es in die Nähe des Bildschirms kommt */
function useArt(a: Art, w: number, near: boolean) {
  const s = useData().settings; const c = a.cover ?? (a.pic || a.path ? null : autoCover(a.name, a.sub ?? '', a.color ?? '#4d5442')); const k = a.cover ? a.key : `auto:${a.name}:${a.sub ?? ''}:${a.color ?? ''}`; const [src, set] = useState(() => a.pic ?? (c ? thumbNow(k, w) : '') ?? '')
  useEffect(() => { if (!near) return; let on = true; if (a.pic) { set(a.pic); return } void (c ? thumb(k, c, w) : picUrl(s, a.path!)).then(u => { if (on) set(u) }, () => {}); return () => { on = false } }, [k, a.pic, a.path, w, near]) // eslint-disable-line react-hooks/exhaustive-deps
  return src
}
export function CoverArt({ a, w = 360, className = '', now, style }: { a: Art; w?: number; className?: string; now?: boolean; style?: React.CSSProperties }) {
  const el = useRef<HTMLSpanElement>(null); const [near, setNear] = useState(!!now); const src = useArt(a, w, near)
  useEffect(() => { if (near || !el.current) return; const o = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) { setNear(true); o.disconnect() } }, { rootMargin: '500px' }); o.observe(el.current); return () => o.disconnect() }, [near])
  if (a.tiles?.length && !a.cover) return a.tiles.length < 4 ? <CoverArt a={a.tiles[0]} w={w} className={className} now={now} style={style} /> : <span className={`st-cover ${className}`} style={style}>{a.tiles.slice(0, 4).map((t, k) => <CoverArt key={k} a={t} w={360} className="!absolute w-1/2 !rounded-none" style={{ left: k % 2 ? '50%' : 0, top: k > 1 ? '50%' : 0 }} />)}</span>
  return <span ref={el} className={`st-cover ${className}`} style={{ background: a.cover?.bg ?? a.color, ...style }}>{src && <img src={src} alt="" decoding="async" draggable={false} />}</span>
}
/** Hintergrundton aus dem tatsächlichen Cover. Mitgelieferte Programme bringen ihre Farbe schon mit. */
export function useGround(a: Art, base: string, fixed: boolean) { const [c, set] = useState(base); const src = useArt(a, 360, !fixed); useEffect(() => { if (fixed || !src) { set(base); return } let on = true; const i = new Image(); i.onload = () => { try { const l = palette(i, 3); if (on && l[0]) set(deep(l[0])) } catch { /* Bild nicht lesbar */ } }; i.src = src; return () => { on = false } }, [src, base, fixed]); return c }
/** Cover mit einer Zeile darunter. Der Titel steht im Cover, für Vorlesehilfen kommt er als Beschriftung dazu. */
export const Tile = ({ i, line, w = 148, onClick, className = '' }: { i: Item; line?: ReactNode; w?: number; onClick?: () => void; className?: string }) => <button className={`press block text-left ${className}`} style={w ? { width: w } : undefined} aria-label={i.doc.name} onClick={onClick ?? (() => go(`/studio/p/${i.id}`))}><CoverArt a={artOf(i)} w={w > 200 ? 640 : 360} />{line && <span className="sub block mt-2 leading-snug">{line}</span>}</button>
export const Sect = ({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) => <section><div className="st-sect"><h2>{title}</h2>{action}</div>{children}</section>
export const Rail = ({ children }: { children: ReactNode }) => <div className="st-rail">{children}</div>
export const TABS: [string, string][] = [['', 'Entdecken'], ['suche', 'Suche'], ['bibliothek', 'Bibliothek'], ['freunde', 'Freunde']]
export function Frame({ tab, children }: { tab: string; children: ReactNode }) {
  const s = useData().settings; const l = TABS.filter(t => t[0] !== 'freunde' || socialOn(s))
  return <Page docked><Header title="Studio" right={<button className="pill press" aria-label="Einstellungen von Studio" onClick={() => go('/studio/einstellungen')}><SlidersHorizontal size={18} strokeWidth={1.6} /></button>} /><nav className="st-tabs" aria-label="Bereiche von Studio">{l.map(([k, n]) => <button key={k} aria-current={k === tab ? 'page' : undefined} onClick={() => go(k ? `/studio/${k}` : '/studio', true)}>{n}</button>)}</nav>{children}</Page>
}
/** Durchsichtiger Kopf, solange das Cover darunter steht. Meldet, wann der kompakte Kopf erscheint. */
export function useCoverHead(at: number) {
  const [on, set] = useState(false); useEffect(() => { let raf = 0; const h = document.documentElement; const f = () => { raf = 0; const p = Math.min(1, Math.max(0, scrollY / at)); h.style.setProperty('--st-p', p.toFixed(3)); const o = p > 0.72; set(o); if (o) delete h.dataset.clear; else h.dataset.clear = '' }; const s = () => { raf ||= requestAnimationFrame(f) }; f(); addEventListener('scroll', s, { passive: true }); return () => { removeEventListener('scroll', s); cancelAnimationFrame(raf); delete h.dataset.clear; h.style.removeProperty('--st-p') } }, [at]); return on
}
export const Range = ({ label, value, set, min, max, step, show, end }: { label: string; value: number; set: (v: number) => void; min: number; max: number; step: number; show?: string; end?: () => void }) => <label className="st-range"><span className="sub">{label}</span><input type="range" min={min} max={max} step={step} value={value} onChange={e => set(+e.target.value)} onPointerUp={end} onKeyUp={end} /><span className="mono text-[13px] text-right text-[var(--ink-2)]">{show}</span></label>

/* ---------- Bilder und Links ---------- */
export const asData = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = () => no(r.error); r.readAsDataURL(b) })
/** Fertiges Bild eines Covers, klein genug zum Mitspeichern und Hochladen */
export async function flat(a: Art, s: Settings, w = 900): Promise<Blob> { if (a.path && !a.cover) { const u = await picUrl(s, a.path); if (!u) throw new Error('Das Cover lässt sich gerade nicht laden.'); return (await fetch(u)).blob() } if (a.pic && !a.cover) return (await fetch(a.pic)).blob(); const c = a.cover ?? autoCover(a.name, a.sub ?? '', a.color ?? '#4d5442'); for (const q of [0.88, 0.76, 0.6]) { const b = await render(c, w, undefined, 'image/jpeg', q); if (b.size < 680000 || q === 0.6) return b } throw new Error() }
/** Bild als Grundlage eines neuen Covers */
export const picCover = async (src: string): Promise<Cover> => ({ v: 1, bg: '#191b18', pic: { src: src.startsWith('data:') && src.length < 420000 ? src : await ownPhoto(await (await fetch(src)).blob()), x: 0, y: 0, zoom: 1, bright: 1, contrast: 1, bw: false, blur: 0 }, tint: null, grain: 0, layers: [] })
export const ownDef = (m: Map<string, Exercise>) => (id: string) => { const e = m.get(id); return e?.custom ? { de: e.de, en: e.en, kind: e.kind, unilateral: e.unilateral, primary: e.primary, secondary: e.secondary, equipment: e.equipment } : null }
const b64 = (b: Uint8Array) => { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') }
export const encodeDoc = (d: Doc) => b64(deflateSync(strToU8(JSON.stringify({ v: 1, d })), { level: 9 }))
export function decodeDoc(t: string): Doc | null { try { const j = JSON.parse(strFromU8(inflateSync(Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), { out: new Uint8Array(400000) }))) as { v: number; d: unknown }; return j.v === 1 ? cleanDoc(j.d) : null } catch { return null } }
const link = (p: string) => `${appUrl().split('?')[0]}#${p}`
export const linkOf = (i: Item, m: Map<string, Exercise>) => i.kind === 'original' || i.kind === 'drop' || i.kind === 'net' ? link(`/studio/p/${i.id}`) : i.row?.pub?.vis === 'public' ? link(`/studio/p/${i.row.pub.id}`) : link(`/studio/link/${encodeDoc(withDefs(i.doc, ownDef(m)))}`)
export async function sendLink(url: string, title: string) { if (navigator.share) try { await navigator.share({ title, url }); return } catch (e) { if ((e as Error).name === 'AbortError') return } try { await navigator.clipboard.writeText(url); toast('Link kopiert') } catch { toast('Teilen ist hier nicht möglich') } }
export function ShareProgram({ i, onClose }: { i: Item; onClose: () => void }) {
  const d = useData(); const a = artOf(i); const free = i.kind === 'own' || i.kind === 'remix'
  const img = async (story: boolean) => { onClose(); try { const c = a.cover ?? (a.pic || a.path ? null : autoCover(a.name, a.sub ?? '', a.color ?? '#4d5442')); const b = c ? await render(c, CW, story ? 1920 : CH) : await flat(a, d.settings); if ((await shareFile(b, `${i.doc.name}${story ? ' Story' : ''}.${b.type === 'image/png' ? 'png' : 'jpg'}`)) === 'saved') toast('Bild gespeichert') } catch (e) { toast(explain(e)) } }
  return <Sheet title="Teilen" sub={i.doc.name} onClose={onClose}><div className="rows -mx-[18px]"><Row icon={<Link2 size={18} strokeWidth={1.6} />} label="Als Link" sub={free && i.row?.pub?.vis !== 'public' ? 'Das Programm steckt im Link, auf dem Server liegt nichts' : 'Öffnet das Programm in RØK STUDIO'} chevron={false} onClick={() => { onClose(); if (DEMO) toast('In der Demo gibt es keine Links'); else void sendLink(linkOf(i, d.exercises), i.doc.name) }} /><Row icon={<ImageIcon size={18} strokeWidth={1.6} />} label="Cover als Bild" chevron={false} onClick={() => void img(false)} />{(a.cover || (!a.pic && !a.path)) && <Row icon={<ImageIcon size={18} strokeWidth={1.6} />} label="Cover als Story" sub="Hochformat 9:16" chevron={false} onClick={() => void img(true)} />}</div></Sheet>
}
export const colArt = (c: Collection, s: Studio): Art => { const r = c.cover ? s.covers.get(c.cover) : null; const tiles = r ? [] : c.items.flatMap(x => { const i = x.k === 'program' ? s.items.get(x.ref) : null; return i ? [artOf(i)] : [] }); return { tiles, cover: r?.doc, key: r ? `${r.id}:${r.updatedAt ?? 0}` : c.id, name: c.name, sub: c.desc, color: '#3b3f36' } }
