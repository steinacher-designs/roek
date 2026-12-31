import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, Delete, Minus, Plus, Search, X } from 'lucide-react'
import { asks, back, closePad, pad, toasts, useStore, type Pad, type Toast, usePadId } from './store'
import { calm, EASE, leave, useLeave } from './motion'
import { clock, fromDisp, num, parseNum, toDisp, unitLabel, type Unit } from '../lib/format'

export function Header({ title, right, left, onBack }: { title?: ReactNode; right?: ReactNode; left?: ReactNode; onBack?: () => void }) {
  return createPortal(<><div className="head-fade" /><header className="head"><div className="flex items-center gap-3 min-w-0 max-w-[560px] w-full mx-auto">
    {left !== undefined ? left : <button className="pill press" aria-label="Zurück" onClick={onBack ?? (() => back())}><ChevronLeft size={21} strokeWidth={1.7} className="-ml-0.5" /></button>}
    <div className="min-w-0 flex-1 truncate text-[17px] font-medium tracking-[-.015em]">{title}</div>{right}
  </div></header></>, document.body)
}
export const Page = ({ children, docked }: { children: ReactNode; docked?: boolean }) => <main className={`page ${docked ? 'docked' : ''}`}>{children}</main>
export const Section = ({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) => <section><div className="sect"><h2 className="h3">{title}</h2>{action}</div>{children}</section>
export const Card = ({ children, className = '', ...p }: { children: ReactNode; className?: string } & React.HTMLAttributes<HTMLDivElement>) => <div className={`glass overflow-hidden ${className}`} {...p}>{children}</div>
export const Rows = ({ children, className = '' }: { children: ReactNode; className?: string }) => <Card className={`rows ${className}`}>{children}</Card>
export function Row({ icon, label, sub, value, onClick, chevron, danger, dot }: { icon?: ReactNode; label: ReactNode; sub?: ReactNode; value?: ReactNode; onClick?: () => void; chevron?: boolean; danger?: boolean; /** Dezenter Punkt für Ungelesenes */ dot?: boolean }) {
  const T = onClick ? 'button' : 'div'
  return <T className="row" onClick={onClick} style={danger ? { color: 'var(--rust-ink)' } : undefined}>{icon && <span className="shrink-0 w-6 grid place-items-center opacity-80">{icon}</span>}<span className="flex-1 min-w-0"><span className="block">{label}{dot && <i className="news-dot ml-2 -mt-0.5 align-middle" role="img" aria-label="Neu" />}</span>{sub != null && sub !== '' && <span className="sub block">{sub}</span>}</span>{value != null && <span className="shrink-0 text-right text-[var(--ink-2)]">{value}</span>}{(chevron ?? (!!onClick && value == null && !danger)) && <ChevronRight size={17} strokeWidth={1.6} className="shrink-0 opacity-45 -mr-1" />}</T>
}
const Switch = ({ on, set, label }: { on: boolean; set: (v: boolean) => void; label: string }) => <button role="switch" aria-checked={on} aria-label={label} className="switch" onClick={e => { e.stopPropagation(); set(!on) }} />
export const ToggleRow = ({ label, sub, on, set }: { label: string; sub?: ReactNode; on: boolean; set: (v: boolean) => void }) => <div className="row"><span className="flex-1"><span className="block">{label}</span>{sub && <span className="sub block">{sub}</span>}</span><Switch on={on} set={set} label={label} /></div>
export function Seg<T extends string>({ value, set, options, label }: { value: T; set: (v: T) => void; options: [T, string][]; label?: string }) {
  const i = Math.max(0, options.findIndex(o => o[0] === value))
  return <div className="seg" role="group" aria-label={label}><span className="mark" style={{ width: `calc((100% - 8px) / ${options.length})`, transform: `translateX(${i * 100}%)` }} />{options.map(([v, l]) => <button key={v} aria-pressed={v === value} onClick={() => set(v)}>{l}</button>)}</div>
}
export function Chips<T extends string>({ value, set, options, wrap, label }: { value: T | T[] | null; set: (v: T) => void; options: readonly (T | [T, string])[]; wrap?: boolean; label?: string }) {
  return <div role="group" aria-label={label} className={wrap ? 'flex flex-wrap gap-[7px]' : 'scroller'}>{options.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return <button key={v} className="chip press shrink-0" aria-pressed={Array.isArray(value) ? value.includes(v) : value === v} onClick={() => set(v)}>{l}</button> })}</div>
}
export const Btn = ({ kind = 'main', sm, className = '', ...p }: { kind?: 'main' | 'soft' | 'acc' | 'rust'; sm?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) => <button {...p} className={`btn btn-${kind} ${sm ? 'btn-sm' : ''} press ${className}`} />
export const IconBtn = ({ label, children, className = '', ...p }: { label: string; children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) => <button aria-label={label} title={label} {...p} className={`w-11 h-11 grid place-items-center rounded-full press shrink-0 ${className}`}>{children}</button>
export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => <div className="glass px-6 py-8"><p className="h3">{title}</p><div className="sub mt-1.5 max-w-[34ch]">{children}</div></div>
export const Label = ({ children }: { children: ReactNode }) => <div className="sub mb-1.5 mt-5 ml-1">{children}</div>
export function Text({ value, set, area, label, ...p }: { value: string; set: (v: string) => void; area?: boolean; label: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value'>) {
  // Eigener Zwischenstand: asynchrones Speichern darf den Cursor nicht verschieben
  const [v, sv] = useState(value); const f = useRef(false); useEffect(() => { if (!f.current) sv(value) }, [value])
  const on = (x: string) => { sv(x); set(x) }
  return area ? <textarea className="field" aria-label={label} placeholder={p.placeholder} value={v} onFocus={() => (f.current = true)} onBlur={() => (f.current = false)} onChange={e => on(e.target.value)} /> : <input {...p} className="field" aria-label={label} value={v} onFocus={() => (f.current = true)} onBlur={() => (f.current = false)} onChange={e => on(e.target.value)} />
}

/** Suchfeld. „Suchen“ auf der Tastatur schließt nur die Tastatur, die Ergebnisse stehen schon da. */
export const SearchField = ({ label, value, set, placeholder = label, className = '' }: { label: string; value: string; set: (v: string) => void; placeholder?: string; className?: string }) => <label className={`field flex items-center gap-2.5 !py-0 ${className}`}><Search size={18} strokeWidth={1.6} className="opacity-55 shrink-0" /><input aria-label={label} type="search" enterKeyHint="search" autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} className="bg-transparent w-full h-12 text-[16px]" placeholder={placeholder} value={value} onChange={e => set(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} /></label>

/* ---------- Zahlenfelder ---------- */
type NumProps = { label: string; value: number | null | undefined; set: (v: number | null) => void; unit?: string; mode?: Pad['mode']; step?: number; weight?: boolean; u?: Unit; placeholder?: string; className?: string }
export function Num({ label, value, set, unit, mode, step, weight, u: wu, placeholder = '–', className = '' }: NumProps) {
  const at = usePadId(); const u = weight ? unitLabel(wu) : unit
  const shown = value == null ? null : mode === 'clock' ? clock(value) : num(weight ? Math.round(toDisp(value, wu) * 100) / 100 : value, 2)
  const open = () => pad.set({ id: label, label, unit: u, mode, step: step ?? (weight ? 2.5 : 1), value: value == null ? null : weight ? Math.round(toDisp(value, wu) * 100) / 100 : value, onChange: v => set(v == null ? null : weight ? fromDisp(v, wu) : v) })
  return <button className={`num press ${at === label ? 'act' : ''} ${className}`} aria-label={`${label}: ${shown ?? 'leer'}`} onClick={open}>{shown ?? <span className="dim">{placeholder}</span>}{u && shown != null && <span className="sub ml-1">{u}</span>}</button>
}
export const NumRow = ({ sub, ...p }: NumProps & { sub?: ReactNode }) => <div className="row"><span className="flex-1"><span className="block">{p.label}</span>{sub && <span className="sub block">{sub}</span>}</span><Num {...p} /></div>

/* Nach dem Loslassen schickt der Browser noch einen Klick hinterher. Inzwischen kann dort schon etwas anderes stehen, also wird genau dieser eine verworfen. */
let last = { at: -1e9, x: 0, y: 0 }
if (typeof window !== 'undefined') window.addEventListener('pointerdown', () => { last.at = -1e9 }, true)
if (typeof window !== 'undefined') window.addEventListener('click', e => { if (e.isTrusted && performance.now() - last.at < 400 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 24) { e.stopPropagation(); e.preventDefault() } }, true)

export function Keypad() {
  const p = useStore(pad)
  return p ? createPortal(<PadShell p={p} />, document.body) : null
}
/** Bleibt beim Wechsel zwischen zwei Feldern stehen, nur der Inhalt wechselt */
function PadShell({ p }: { p: Pad }) {
  const ref = useLeave<HTMLDivElement>({ transform: 'translateY(100%)' }, 200, 79)
  useEffect(() => {
    const out = (e: PointerEvent) => { const t = e.target as HTMLElement; if (!ref.current?.contains(t) && !t.closest('[data-pad]') && !t.closest('.num')) closePad() }
    addEventListener('pointerdown', out, true); return () => { removeEventListener('pointerdown', out, true); document.documentElement.style.setProperty('--pad', '0px') }
  }, [ref])
  useEffect(() => { document.documentElement.style.setProperty('--pad', `${ref.current?.offsetHeight ?? 0}px`) }, [p.id, ref])
  return <div className="pad" ref={ref} role="dialog" aria-label={p.label}><PadBody key={p.id} p={p} /></div>
}
function PadBody({ p }: { p: Pad }) {
  const fmt = (v: number | null) => (v == null ? '' : p.mode === 'clock' ? clock(v) : num(v, 2).replace(/\./g, ''))
  const [s, setS] = useState(fmt(p.value)); const fresh = useRef(true); const cur = useRef(s)
  const push = (t: string) => { cur.current = t; setS(t); p.onChange(p.mode === 'clock' ? clockVal(t) : parseNum(t)) }
  const clockVal = (t: string) => { const d = t.replace(/\D/g, ''); return d ? Number(d.slice(0, -4) || 0) * 3600 + Number(d.slice(-4, -2) || 0) * 60 + Number(d.slice(-2)) : null }
  const key = (k: string) => {
    navigator.vibrate?.(4)
    if (k === 'del') { const n = fresh.current ? '' : cur.current.slice(0, -1); fresh.current = false; return push(p.mode === 'clock' ? shape(n) : n) }
    const b = fresh.current ? '' : cur.current; fresh.current = false
    if (p.mode === 'clock') return push(shape(b + k))
    if (k === ',') { if (p.mode === 'int' || b.includes(',')) return; return push((b || '0') + ',') }
    if (b.replace(/\D/g, '').length >= 6 || /,\d\d$/.test(b)) return
    push(b === '0' ? k : b + k)
  }
  const shape = (t: string) => { const d = t.replace(/\D/g, '').replace(/^0+/, '').slice(-6); if (!d) return ''; const q = d.padStart(3, '0'); return q.length > 4 ? `${q.slice(0, -4)}:${q.slice(-4, -2)}:${q.slice(-2)}` : `${q.slice(0, -2)}:${q.slice(-2)}` }
  const bump = (d: number) => { const v = Math.max(0, Math.round(((p.mode === 'clock' ? clockVal(cur.current) : parseNum(cur.current)) ?? 0) * 100 + d * (p.step ?? 1) * 100) / 100); fresh.current = true; push(fmt(v)) }
  const next = () => { closePad(); p.next?.() }
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || /INPUT|TEXTAREA/.test((e.target as HTMLElement).tagName)) return
      if (/^\d$/.test(e.key)) key(e.key); else if (e.key === ',' || e.key === '.') key(','); else if (e.key === 'Backspace') key('del'); else if (e.key === 'Enter' || e.key === 'Tab') next(); else if (e.key === 'Escape') closePad(); else if (e.key === 'ArrowUp') bump(1); else if (e.key === 'ArrowDown') bump(-1); else return
      e.preventDefault()
    }
    addEventListener('keydown', h, true); return () => removeEventListener('keydown', h, true)
  })
  /* Zwei Daumen: Liegen zwei Finger zugleich auf den Tasten, meldet der Browser für keinen einen Klick. Deshalb zählt hier das Loslassen je Finger,
     und eine noch gedrückte Taste gilt, sobald die nächste berührt wird. Wegziehen bricht ab. */
  const act = (k: string) => (k === 'go' ? next() : k === '+' ? bump(1) : k === '-' ? bump(-1) : key(k))
  const down = useRef(new Map<number, HTMLElement>())
  const commit = (id: number) => { const b = down.current.get(id); if (!b) return; down.current.delete(id); delete b.dataset.down; act(b.dataset.k!) }
  const keys = {
    onPointerDown: (e: React.PointerEvent) => { const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-k]'); if (!b || b.disabled || e.button) return; for (const id of [...down.current.keys()]) commit(id); if (!b.isConnected) return; b.dataset.down = ''; down.current.set(e.pointerId, b); b.setPointerCapture?.(e.pointerId) },
    onPointerUp: (e: React.PointerEvent) => { const b = down.current.get(e.pointerId); if (!b) return; const r = b.getBoundingClientRect(); const mark = () => { last = { at: performance.now(), x: e.clientX, y: e.clientY } }; mark(); if (e.clientX > r.left - 10 && e.clientX < r.right + 10 && e.clientY > r.top - 10 && e.clientY < r.bottom + 10) { commit(e.pointerId); mark() } else { down.current.delete(e.pointerId); delete b.dataset.down } },
    onPointerCancel: (e: React.PointerEvent) => { const b = down.current.get(e.pointerId); if (b) { delete b.dataset.down; down.current.delete(e.pointerId) } },
    // Tastatur und Bedienungshilfen lösen nur einen Klick aus, der hier ankommt
    onClick: (e: React.MouseEvent) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-k]'); if (b) act(b.dataset.k!) },
  }
  const K = ['1', '2', '3', '+', '4', '5', '6', '-', '7', '8', '9', 'del', ',', '0']
  return <>
    <div className="flex items-end justify-between px-2 pb-2"><div className="min-w-0"><div className="sub truncate">{p.label}</div>{p.hint && <div className="text-[13px] text-[var(--ink-3)]">{p.hint}</div>}</div><div className="mono text-[30px] leading-none font-medium pr-1" data-testid="pad-value">{s || <span className="dim">0</span>}{p.unit && <span className="font-sans text-[14px] text-[var(--ink-2)] ml-1.5">{p.unit}</span>}</div></div>
    {!!p.chips?.length && <div className="scroller !mx-0 !px-1 pb-2">{p.chips.map(c => <button key={c.label} className="chip press shrink-0" onClick={() => { if (c.run) c.run(); else { fresh.current = true; push(fmt(c.value!)) } }}>{c.label}</button>)}</div>}
    <div className="keys" {...keys}>{K.map(k => k === '+' || k === '-' ? <button key={k} data-k={k} className="alt" aria-label={k === '+' ? 'Erhöhen' : 'Verringern'}><span className="flex items-center gap-1">{k === '+' ? <Plus size={15} /> : <Minus size={15} />}{p.mode === 'clock' ? `${p.step ?? 1} s` : num(p.step ?? 1)}</span></button> : k === 'del' ? <button key={k} data-k={k} className="alt" aria-label="Ziffer löschen"><Delete size={21} strokeWidth={1.6} /></button> : <button key={k} data-k={k} disabled={k === ',' && (p.mode === 'int' || p.mode === 'clock')}>{k}</button>)}<button data-k="go" className="go col-span-2">{p.nextLabel ?? 'Fertig'}</button></div>
  </>
}

/* ---------- Bottom Sheet ---------- */
export function Sheet({ title, sub, onClose, children, footer, over, tall, className = '' }: { className?: string; title?: ReactNode; sub?: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; over?: boolean; /** Feste Höhe, damit beim Suchen nichts springt */ tall?: boolean }) {
  const el = useRef<HTMLDivElement>(null); const dim = useRef<HTMLDivElement>(null); const fn = useRef(onClose); fn.current = onClose
  /* Ziehen: folgt dem Finger, schließt bei genug Weg oder Schwung und federt sonst zurück */
  const g = useRef<{ y0: number; d: number; t: number; y: number; v: number } | null>(null)
  const settle = () => { const e = el.current; if (!e) return; const from = e.style.transform; e.style.transform = ''; if (dim.current) { dim.current.style.opacity = ''; dim.current.style.transition = 'opacity .24s' } if (from && !calm()) e.animate([{ transform: from }, { transform: 'none' }], { duration: 300, easing: EASE }) }
  const close = () => { closePad(); fn.current(); setTimeout(() => { if (el.current?.style.transform) settle() }, 60) }
  const grab = (y: number) => { const e = el.current; if (!e) return; const m = new DOMMatrix(getComputedStyle(e).transform).m42; e.style.animation = 'none'; e.style.transform = m > 1 ? `translateY(${m}px)` : ''; g.current = { y0: y - m, d: m, t: performance.now(), y, v: 0 } }
  const drag = (y: number) => { const q = g.current; const e = el.current; if (!q || !e) return; const n = performance.now(); q.v = 0.6 * ((y - q.y) / Math.max(1, n - q.t)) + 0.4 * q.v; q.t = n; q.y = y; q.d = Math.max(0, y - q.y0); e.style.transform = `translateY(${q.d}px)`; if (dim.current) { dim.current.style.transition = 'none'; dim.current.style.opacity = String(Math.max(0, 1 - q.d / e.offsetHeight)) } }
  const drop = () => { const q = g.current; g.current = null; if (!q) return; if (performance.now() - q.t > 90) q.v = 0; if (q.d > 110 || (q.v > 0.5 && q.d > 16)) close(); else settle() }
  useLayoutEffect(() => { const e = el.current; const s = dim.current; return () => { leave(s, { opacity: 0 }, 240, over ? 69 : 59); leave(e, { transform: 'translateY(103%)' }, 260, over ? 70 : 60) } }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !pad.get() && [...document.querySelectorAll('.sheet:not([data-leaving])')].pop() === el.current) close() }
    addEventListener('keydown', k); const o = document.body.style.overflow; document.body.style.overflow = 'hidden'; const f = document.activeElement as HTMLElement | null; const n = el.current; n?.focus({ preventScroll: true })
    // Auch der Inhalt lässt sich nach unten ziehen, solange er ganz oben steht
    const b = n?.querySelector<HTMLElement>('.body'); let a: { x: number; y: number } | null = null
    const ts = (e: TouchEvent) => { const t = e.target as HTMLElement; a = e.touches.length === 1 && (b?.scrollTop ?? 1) <= 0 && !t.closest('input, textarea, select, .touch-none, [data-nodrag]') ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null }
    const tm = (e: TouchEvent) => { if (g.current && a) { if (e.cancelable) e.preventDefault(); return drag(e.touches[0].clientY) } if (!a) return; const dy = e.touches[0].clientY - a.y; const dx = Math.abs(e.touches[0].clientX - a.x); if (dy > 5 && dy > dx * 1.4 && b!.scrollTop <= 0 && e.cancelable) { e.preventDefault(); grab(e.touches[0].clientY) } else if (dy < -3 || dx > 8) a = null }
    const te = () => { if (a && g.current) drop(); a = null }
    b?.addEventListener('touchstart', ts, { passive: true }); b?.addEventListener('touchmove', tm, { passive: false }); b?.addEventListener('touchend', te); b?.addEventListener('touchcancel', te)
    return () => { removeEventListener('keydown', k); document.body.style.overflow = o; f?.focus?.({ preventScroll: true }) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const move = { onPointerDown: (e: React.PointerEvent) => { if ((e.target as HTMLElement).closest('button')) return; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); grab(e.clientY) }, onPointerMove: (e: React.PointerEvent) => drag(e.clientY), onPointerUp: drop, onPointerCancel: drop }
  return createPortal(<><div ref={dim} className={`scrim ${over ? 'over' : ''}`} onClick={close} /><div ref={el} tabIndex={-1} role="dialog" aria-modal="true" className={`sheet outline-none ${over ? 'over' : ''} ${tall ? 'tall' : ''} ${className}`}>
    <div className="shrink-0 touch-none" {...move}><div className="mx-auto mt-2 h-1 w-9 rounded-full bg-white/20" /><div className="flex items-start gap-3 px-[18px] pt-3 pb-3"><div className="flex-1 min-w-0 pt-1.5"><div className="h2">{title}</div>{sub && <div className="sub mt-0.5">{sub}</div>}</div><IconBtn label="Schließen" onClick={close} className="bg-white/[.07] !w-9 !h-9 mt-1"><X size={17} strokeWidth={1.8} /></IconBtn></div></div>
    <div className="body">{children}{footer && <div className="sticky bottom-0 pt-4 -mb-1">{footer}</div>}<div style={{ height: 'var(--pad, 0px)' }} /></div>
  </div></>, document.body)
}
export function AskHost() {
  const a = useStore(asks); if (!a) return null
  return <Sheet over title={a.title} onClose={() => a.done(null)}><div className="sub text-[15px] -mt-1 mb-5">{a.text}</div><div className="grid gap-2">{a.actions.map(x => <Btn key={x.value} kind={x.kind ?? 'soft'} onClick={() => a.done(x.value)}>{x.label}</Btn>)}</div></Sheet>
}
export function ToastHost() { const t = useStore(toasts); return t ? <ToastView key={t.id} t={t} /> : null }
function ToastView({ t }: { t: Toast }) {
  const ref = useLeave<HTMLDivElement>({ opacity: 0, transform: 'translateY(8px)' }, 170, 89)
  return <div className={`toast ${t.top ? 'up' : ''}`} role="status" ref={ref}><span className="py-2">{t.text}</span>{t.undo && <button className="font-medium px-4 h-10 rounded-full bg-black/8 shrink-0" onClick={() => { void t.undo!(); toasts.set(null) }}>{t.label ?? 'Rückgängig'}</button>}</div>
}
/** Auswahl aus einer Liste */
export function PickRow<T extends string>({ label, value, options, set, sub }: { label: string; value: T; options: [T, string][]; set: (v: T) => void; sub?: ReactNode }) {
  const [o, so] = useState<false | 'page' | 'over'>(false)
  return <><Row label={label} sub={sub} value={options.find(x => x[0] === value)?.[1] ?? '–'} chevron onClick={() => so(document.querySelector('.sheet:not([data-leaving])') ? 'over' : 'page')} />{o && <Sheet over={o === 'over'} title={label} onClose={() => so(false)}><div className="rows -mx-[18px]">{options.map(([v, l]) => <button key={v} className="row" onClick={() => { set(v); so(false) }}><span className="flex-1">{l}</span>{v === value && <span className="w-2 h-2 rounded-full" style={{ background: 'var(--accent)' }} />}</button>)}</div></Sheet>}</>
}
/** Wischgeste nach links gibt eine Aktion frei */
export function Swipe({ children, onDelete, label = 'Löschen' }: { children: ReactNode; onDelete: () => void; label?: string }) {
  const el = useRef<HTMLDivElement>(null); const box = useRef<HTMLDivElement>(null); const s = useRef<{ x: number; y: number; on: boolean } | null>(null); const [dx, sdx] = useState(0)
  const out = () => { const b = box.current; if (!b || calm()) return onDelete(); void b.animate([{ height: `${b.offsetHeight}px`, opacity: 1 }, { height: '0px', opacity: 0 }], { duration: 170, easing: EASE }).finished.then(onDelete, onDelete) }
  return <div ref={box} className="relative overflow-hidden"><button tabIndex={dx < 0 ? 0 : -1} aria-hidden={dx === 0} aria-label={label} className="absolute inset-y-0 right-0 w-[92px] text-[14px] text-[#e8b7a5] bg-[rgba(153,94,73,.34)]" style={{ visibility: dx < 0 ? 'visible' : 'hidden' }} onClick={() => { sdx(0); out() }}>{label}</button>
    <div ref={el} style={{ transform: `translateX(${dx}px)`, transition: s.current?.on ? 'none' : 'transform .22s var(--ease)', touchAction: 'pan-y', background: dx ? 'rgba(38,42,36,.96)' : undefined }}
      onPointerDown={e => { s.current = { x: e.clientX - dx, y: e.clientY, on: false } }}
      onPointerMove={e => { const q = s.current; if (!q || !e.buttons) return; const d = e.clientX - q.x; if (!q.on && Math.abs(d - dx) > 9 && Math.abs(d - dx) > Math.abs(e.clientY - q.y) * 1.4) { q.on = true; el.current?.setPointerCapture(e.pointerId) } if (q.on) sdx(Math.min(0, Math.max(-170, d))) }}
      onPointerUp={() => { const q = s.current; s.current = null; if (q?.on) { if (dx < -150) { sdx(0); out() } else sdx(dx < -44 ? -92 : 0) } else if (dx) sdx(0) }} onPointerCancel={() => { s.current = null; sdx(0) }}
      onClickCapture={e => { if (dx) { e.stopPropagation(); e.preventDefault() } }}>{children}</div></div>
}
