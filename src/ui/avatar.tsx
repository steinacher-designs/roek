import { useEffect, useRef, useState } from 'react'
import { Camera, Check, ImagePlus, Trash2 } from 'lucide-react'
import { useData } from '../lib/data'
import { patchSettings } from '../lib/db'
import { clampCrop, cutPhoto, initials, inkOn, MONO_COLORS, MOTIFS, openPhoto, TEXTURES, type Avatar as A, type Crop, type Texture } from '../lib/avatar'
import { buzz } from '../lib/effects'
import { Btn, Chips, Label, Row, Rows, Sheet, Text, ToggleRow } from './kit'
import { Mark } from './brand'
import { asset, toast } from './store'

const TEX: Record<Texture, string | null> = { none: null, grain: 'bg/grain.png', concrete: 'bg/t-concrete.webp', stone: 'bg/t-stone.webp', steel: 'bg/t-iron.webp' }
/** Rundes Profilbild. Ohne Auswahl die Initialen in der Akzentfarbe, ohne Namen das Ø. */
export function Avatar({ a, name, accent, size }: { a?: A; name: string; accent: string; size: number }) {
  const k = a?.k ?? 'none'; const st = { width: size, height: size }; const cls = 'avatar'
  if (k === 'photo' && a!.photo) return <span className={cls} style={st} key={a!.photo.slice(-40)}><img src={a!.photo} alt="" draggable={false} /></span>
  if (k === 'motif' && a!.id) return <span className={cls} style={st} key={a!.id}><img src={asset(`avatar/${a!.id}.webp`)} alt="" draggable={false} /></span>
  const mono = k === 'mono'; const c = mono ? a!.color ?? MONO_COLORS[1] : accent; const t = (mono && a!.text?.trim()) || initials(name); const tex = TEX[mono ? a!.tex ?? 'none' : 'none']; const ink = inkOn(c)
  return <span className={cls} style={{ ...st, background: c, color: ink }} key={`${c}${tex}`}>{tex && <span className="absolute inset-0 bg-cover" style={{ backgroundImage: `url(${asset(tex)})`, mixBlendMode: 'overlay', opacity: a!.tex === 'grain' ? 0.5 : 0.75, backgroundSize: a!.tex === 'grain' ? size : undefined }} />}{t ? <span className="relative font-medium tracking-[-.045em] leading-none" style={{ fontSize: size * (t.length > 2 ? 0.29 : 0.37) }}>{t}</span> : <span className="relative"><Mark size={size * 0.46} /></span>}</span>
}
export function MyAvatar({ size }: { size: number }) { const s = useData().settings; return <Avatar a={s.avatar} name={s.name} accent={s.appearance.accent} size={size} /> }

const TABS = [...MOTIFS.map(m => [m.id, m.name] as [string, string]), ['mono', 'Monogram'] as [string, string]]
export function AvatarSheet({ onClose }: { onClose: () => void }) {
  const s = useData().settings; const a = s.avatar; const [tab, setTab] = useState(() => (a?.k === 'mono' ? 'mono' : MOTIFS.find(m => m.items.some(i => i[0] === a?.id))?.id ?? 'nature')); const [src, setSrc] = useState<HTMLCanvasElement | null>(null)
  const pic = useRef<HTMLInputElement>(null); const cam = useRef<HTMLInputElement>(null); const set = (x: A) => { buzz(s); void patchSettings({ avatar: x }) }
  const open = async (f?: File) => { if (!f) return; try { setSrc(await openPhoto(f)) } catch { toast('Dieses Bild lässt sich nicht öffnen') } }
  const mono: A = a?.k === 'mono' ? a : { k: 'mono', color: MONO_COLORS[1], tex: 'none' }; const items = MOTIFS.find(m => m.id === tab)?.items
  const cell = (key: string, label: string, on: boolean, act: () => void, pv: A) => <button key={key} className="press grid justify-items-center" aria-label={label} aria-pressed={on} onClick={act}><span className="relative"><Avatar a={pv} name={s.name} accent={s.appearance.accent} size={96} />{on && <span className="absolute right-0 bottom-0 w-[26px] h-[26px] rounded-full bg-[#e4e3da] text-[#171a16] grid place-items-center"><Check size={15} strokeWidth={2.4} /></span>}</span></button>
  const upload = (r: typeof pic, p: object) => <input ref={r} type="file" accept="image/*" hidden {...p} onChange={e => { void open(e.target.files?.[0]); e.target.value = '' }} />
  return <Sheet tall title="Profilbild" onClose={onClose}>{upload(pic, { 'data-testid': 'avatar-file' })}{upload(cam, { capture: 'user' })}
    <div className="grid justify-items-center pb-5 pt-1"><MyAvatar size={124} /></div>
    <div className="grid grid-cols-2 gap-2"><Btn kind="soft" sm className="!min-h-[46px]" onClick={() => pic.current?.click()}><ImagePlus size={17} strokeWidth={1.7} />Foto auswählen</Btn><Btn kind="soft" sm className="!min-h-[46px]" onClick={() => cam.current?.click()}><Camera size={17} strokeWidth={1.7} />Aufnehmen</Btn></div>
    <div className="mt-4"><Chips label="Sammlung" value={tab} set={setTab} options={TABS} /></div>
    <div key={tab} className="swap">{items ? <div className="grid grid-cols-3 gap-y-4 mt-5">{items.map(([id, n]) => cell(id, n, a?.k === 'motif' && a.id === id, () => set({ k: 'motif', id }), { k: 'motif', id }))}</div> : <>
      <div className="mt-5"><Text label="Initialen" placeholder={initials(s.name) || 'Initialen'} maxLength={3} autoCapitalize="characters" autoCorrect="off" value={mono.text ?? ''} set={text => void patchSettings({ avatar: { ...mono, text: text.toLocaleUpperCase('de').slice(0, 3) } })} /></div>
      <Label>Farbe</Label><div className="grid grid-cols-6 gap-y-3 justify-items-center" role="group" aria-label="Farbe">{MONO_COLORS.map(c => <button key={c} className="press w-11 h-11 rounded-full grid place-items-center" style={{ background: c, color: inkOn(c), boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.08)' }} aria-label={`Farbe ${c}`} aria-pressed={mono.color === c} onClick={() => set({ ...mono, color: c })}>{a?.k === 'mono' && a.color === c && <Check size={17} strokeWidth={2.2} />}</button>)}</div>
      <Label>Oberfläche</Label><div className="grid grid-cols-3 gap-y-4 mt-1">{TEXTURES.map(([t, n]) => cell(t, n, a?.k === 'mono' && (a.tex ?? 'none') === t, () => set({ ...mono, tex: t }), { ...mono, tex: t }))}</div></>}</div>
    <Rows className="mt-6"><ToggleRow label="Auf der Startseite zeigen" sub="Neben der Begrüßung" on={s.avatarHome} set={avatarHome => void patchSettings({ avatarHome })} />{a?.k === 'photo' && <ToggleRow label="Foto mit dem Konto abgleichen" sub="Sonst bleibt es nur auf diesem Gerät" on={!!a.sync} set={sync => void patchSettings({ avatar: { ...a, sync } })} />}{a && a.k !== 'none' && <Row danger icon={<Trash2 size={18} strokeWidth={1.6} />} label="Profilbild entfernen" onClick={() => { const old = a; void patchSettings({ avatar: { k: 'none' } }); toast('Profilbild entfernt', () => patchSettings({ avatar: old })) }} />}</Rows>
    {src && <CropSheet src={src} onClose={() => setSrc(null)} onDone={photo => { set({ k: 'photo', photo, sync: a?.k === 'photo' ? a.sync : false }); setSrc(null) }} />}</Sheet>
}
/** Verschieben mit einem Finger, vergrößern mit zwei Fingern oder dem Regler */
function CropSheet({ src, onDone, onClose }: { src: HTMLCanvasElement; onDone: (u: string) => void; onClose: () => void }) {
  const [c, setC] = useState<Crop>({ x: 0, y: 0, zoom: 1 }); const cur = useRef(c); cur.current = c; const box = useRef<HTMLDivElement>(null); const cv = useRef<HTMLDivElement>(null); const pts = useRef(new Map<number, { x: number; y: number }>())
  const put = (n: Crop) => { const v = clampCrop(n, src.width, src.height); cur.current = v; setC(v) }
  useEffect(() => { src.style.cssText = 'width:100%;height:100%;display:block'; cv.current!.append(src) }, [src])
  const m = Math.min(src.width, src.height)
  const move = (e: React.PointerEvent) => {
    const p = pts.current; const o = p.get(e.pointerId); if (!o) return; const w = box.current!.offsetWidth; const r = box.current!.getBoundingClientRect(); const n = { x: e.clientX, y: e.clientY }; const q = cur.current
    const other = [...p.entries()].find(([id]) => id !== e.pointerId)?.[1]; p.set(e.pointerId, n)
    if (!other) return put({ ...q, x: q.x + (n.x - o.x) / w, y: q.y + (n.y - o.y) / w })
    // Zwei Finger: um die Mitte zwischen den Fingern vergrößern
    const d0 = Math.hypot(o.x - other.x, o.y - other.y) || 1; const d1 = Math.hypot(n.x - other.x, n.y - other.y); const zoom = Math.min(5, Math.max(1, (q.zoom * d1) / d0)); const f = zoom / q.zoom
    const c0 = { x: ((o.x + other.x) / 2 - r.left) / w - 0.5, y: ((o.y + other.y) / 2 - r.top) / w - 0.5 }; const c1 = { x: ((n.x + other.x) / 2 - r.left) / w - 0.5, y: ((n.y + other.y) / 2 - r.top) / w - 0.5 }
    put({ zoom, x: c1.x - (c0.x - q.x) * f, y: c1.y - (c0.y - q.y) * f })
  }
  const up = (e: React.PointerEvent) => { pts.current.delete(e.pointerId) }
  return <Sheet over title="Ausschnitt wählen" onClose={onClose} footer={<Btn className="w-full" onClick={() => onDone(cutPhoto(src, c))}>Übernehmen</Btn>}>
    <div ref={box} data-nodrag data-testid="crop" className="relative mx-auto w-full max-w-[320px] aspect-square rounded-full overflow-hidden touch-none bg-black/30 cursor-grab" onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY }) }} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <div ref={cv} className="absolute left-1/2 top-1/2 will-change-transform pointer-events-none" style={{ width: `${(src.width / m) * 100}%`, height: `${(src.height / m) * 100}%`, transform: `translate(-50%, -50%) translate(${(c.x * 100 * m) / src.width}%, ${(c.y * 100 * m) / src.height}%) scale(${c.zoom})` }} /></div>
    <label className="block mt-5"><span className="sub">Vergrößern</span><input type="range" aria-label="Vergrößern" min={1} max={5} step={0.01} value={c.zoom} onChange={e => { const zoom = +e.target.value; const f = zoom / c.zoom; put({ zoom, x: c.x * f, y: c.y * f }) }} /></label></Sheet>
}
