import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ArrowDown, ArrowUp, Download, X } from 'lucide-react'
import { store } from '../../src/lib/signal'
import { useSyncExternalStore } from 'react'
import { call, me } from './api'

export function useStore<T>(s: { get: () => T; sub: (f: () => void) => () => void }) { return useSyncExternalStore(s.sub, s.get) }
/* Adresse: #/bereich/unterseite */
export const route = store(location.hash.slice(2)); addEventListener('hashchange', () => { route.set(location.hash.slice(2)); scrollTo(0, 0) })
export const go = (p: string) => { location.hash = `/${p}` }
export const may = (n: number) => (me.get()?.level ?? 0) >= n

export const toastS = store(''); let tt: ReturnType<typeof setTimeout>
export const toast = (t: string) => { toastS.set(t); clearTimeout(tt); tt = setTimeout(() => toastS.set(''), 3600) }
export const msg = (e: unknown) => (e as Error)?.message ?? String(e)
/** Daten laden und, solange die Seite sichtbar ist, im Takt erneuern */
export function useApi<T>(action: string, p: Record<string, unknown> = {}, every = 0) {
  const k = JSON.stringify(p); const [s, set] = useState<{ data: T | null; err: string; k: string }>({ data: null, err: '', k: '' }); const n = useRef(0)
  const load = useCallback(async () => { const i = ++n.current; try { const data = await call<T>(action, JSON.parse(k)); if (i === n.current) set({ data, err: '', k }) } catch (e) { if (i === n.current) set(o => ({ ...o, err: msg(e), k })) } }, [action, k])
  useEffect(() => { void load(); if (!every) return; const t = setInterval(() => { if (!document.hidden) void load() }, every); return () => clearInterval(t) }, [load, every])
  return { data: s.data, err: s.err, load, busy: s.k !== k }
}
export function useDo() { const [busy, set] = useState(false); return { busy, run: async (f: () => Promise<unknown>, ok?: string) => { if (busy) return false; set(true); try { await f(); if (ok) toast(ok); return true } catch (e) { toast(msg(e)); return false } finally { set(false) } } } }

/* ---------- Formate ---------- */
export const nf = (n: number | null | undefined, d = 0) => (n == null ? '–' : new Intl.NumberFormat('de-AT', { maximumFractionDigits: d }).format(n))
export const pct = (a: number, b: number) => (b ? `${nf((a / b) * 100, a / b < 0.1 ? 1 : 0)} %` : '–')
export const date = (t?: string | null) => (t ? new Date(t).toLocaleDateString('de-AT', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '–')
export const time = (t?: string | null) => (t ? new Date(t).toLocaleString('de-AT', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '–')
export const ago = (t?: string | null) => { if (!t) return 'nie erfasst'; const m = (Date.now() - Date.parse(t)) / 6e4; return m < 1 ? 'gerade eben' : m < 60 ? `vor ${Math.floor(m)} min` : m < 1440 ? `vor ${Math.floor(m / 60)} h` : m < 1440 * 31 ? `vor ${Math.floor(m / 1440)} ${m < 2880 ? 'Tag' : 'Tagen'}` : date(t) }
export const bytes = (b: number) => (b < 1024 ? `${b} B` : b < 1048576 ? `${nf(b / 1024, 0)} KB` : b < 1073741824 ? `${nf(b / 1048576, 1)} MB` : `${nf(b / 1073741824, 2)} GB`)
/** Zellen, die mit =, +, - oder @ beginnen, würden Tabellenprogramme als Formel ausführen */
const cell = (v: unknown) => { let s = v == null ? '' : typeof v === 'number' ? String(v).replace('.', ',') : String(v); if (typeof v === 'string' && /^[=+\-@\t]/.test(s)) s = `'${s}`; return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
export function csv(name: string, rows: unknown[][]) { const u = URL.createObjectURL(new Blob(['\ufeff', rows.map(r => r.map(cell).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' })); const a = document.createElement('a'); a.href = u; a.download = `roek-${name}-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000) }
export const CsvBtn = ({ onClick }: { onClick: () => void }) => <button className="btn" onClick={onClick}><Download size={15} strokeWidth={1.7} />CSV</button>

/* ---------- Bausteine ---------- */
export const Head = ({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) => <header className="flex flex-wrap items-end gap-x-6 gap-y-4 mb-7"><div className="flex-1 min-w-[200px]"><h1>{title}</h1>{sub && <p className="sub mt-1.5 max-w-[70ch]">{sub}</p>}</div>{children && <div className="flex flex-wrap gap-2 items-center max-w-full">{children}</div>}</header>
export const Part = ({ title, sub, action, children, className = '' }: { title: string; sub?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) => <section className={className}><div className="flex items-end gap-4 mb-3.5"><div className="flex-1"><h2>{title}</h2>{sub && <p className="sub mt-0.5">{sub}</p>}</div>{action}</div>{children}</section>
export const Void = ({ children }: { children: ReactNode }) => <p className="sub py-7 max-w-[62ch] leading-relaxed">{children}</p>
export const State = ({ err, load }: { err: string; load: () => void }) => (err ? <div className="py-10"><p>{err}</p><button className="btn mt-4" onClick={() => void load()}>Erneut laden</button></div> : <p className="sub py-10" role="status">Wird geladen</p>)
export const Switch = ({ on, set, label, disabled }: { on: boolean; set: (v: boolean) => void; label: string; disabled?: boolean }) => <button type="button" role="switch" aria-checked={on} aria-label={label} className="switch" disabled={disabled} onClick={() => set(!on)} />
export function Field({ label, children, hint }: { label: string; children: (id: string) => ReactNode; hint?: ReactNode }) { const id = useId(); return <div className="mb-4"><label className="lab" htmlFor={id}>{label}</label>{children(id)}{hint && <p className="sub mt-1.5">{hint}</p>}</div> }
export const Input = ({ label, value, set, hint, ...p }: { label: string; value: string; set: (v: string) => void; hint?: ReactNode } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value'>) => <Field label={label} hint={hint}>{id => <input id={id} className="field" value={value} onChange={e => set(e.target.value)} {...p} />}</Field>
export const Area = ({ label, value, set, hint, ...p }: { label: string; value: string; set: (v: string) => void; hint?: ReactNode } & Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'value'>) => <Field label={label} hint={hint}>{id => <textarea id={id} className="field" value={value} onChange={e => set(e.target.value)} {...p} />}</Field>
export const Select = <T extends string>({ label, value, set, options, hint, bare }: { label: string; value: T; set: (v: T) => void; options: readonly (readonly [T, string])[]; hint?: ReactNode; bare?: boolean }) => { const s = (id?: string) => <select id={id} aria-label={bare ? label : undefined} className={`field ${bare ? '!w-auto' : ''}`} value={value} onChange={e => set(e.target.value as T)}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>; return bare ? s() : <Field label={label} hint={hint}>{s}</Field> }
export const Seg = <T extends string>({ label, value, set, options }: { label: string; value: T; set: (v: T) => void; options: readonly (readonly [T, string])[] }) => <div className="seg" role="group" aria-label={label}>{options.map(([v, l]) => <button key={v} aria-pressed={v === value} onClick={() => set(v)}>{l}</button>)}</div>
export const Tabs = <T extends string>({ value, set, options }: { value: T; set: (v: T) => void; options: readonly (readonly [T, string, number?])[] }) => <div className="tabs mb-6" role="tablist">{options.map(([v, l, n]) => <button key={v} role="tab" aria-selected={v === value} onClick={() => set(v)}>{l}{n ? <span className="mono ml-1.5 text-[var(--sage-ink)]">{n}</span> : null}</button>)}</div>
export const Pair = ({ k, children }: { k: string; children: ReactNode }) => <div className="flex gap-4 py-2.5 items-baseline"><span className="sub w-[150px] shrink-0">{k}</span><span className="flex-1 min-w-0 break-words">{children}</span></div>
/** Fokus im Fenster halten, Escape schließt */
function useTrap(close: () => void) {
  const r = useRef<HTMLDivElement>(null); const c = useRef(close); c.current = close
  useEffect(() => { const old = document.activeElement as HTMLElement | null; const el = r.current!; (el.querySelector<HTMLElement>('[autofocus], .body input, .body textarea') ?? el).focus({ preventScroll: true }); const f = (e: KeyboardEvent) => { const all = document.querySelectorAll('[role="dialog"]'); if (all[all.length - 1] !== el) return; if (e.key === 'Escape') { e.preventDefault(); c.current() } if (e.key !== 'Tab') return; const l = [...el.querySelectorAll<HTMLElement>('button:not(:disabled), input, select, textarea, a[href], [tabindex="0"]')]; if (!l.length) return; if (e.shiftKey && document.activeElement === l[0]) { e.preventDefault(); l[l.length - 1].focus() } else if (!e.shiftKey && document.activeElement === l[l.length - 1]) { e.preventDefault(); l[0].focus() } }; addEventListener('keydown', f); const o = document.documentElement.style.overflow; document.documentElement.style.overflow = 'hidden'; return () => { removeEventListener('keydown', f); document.documentElement.style.overflow = o; old?.focus?.({ preventScroll: true }) } }, []); return r
}
export function Drawer({ title, sub, onClose, footer, wide, children }: { title: ReactNode; sub?: ReactNode; onClose: () => void; footer?: ReactNode; wide?: boolean; children: ReactNode }) { const r = useTrap(onClose); return createPortal(<><div className="veil" onClick={onClose} /><div ref={r} tabIndex={-1} role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : 'Details'} className={`drawer outline-none ${wide ? 'wide' : ''}`}><header><div className="flex-1 min-w-0"><div className="text-[17px] font-medium tracking-[-.02em] truncate">{title}</div>{sub && <div className="sub truncate">{sub}</div>}</div><button className="btn icon bare" aria-label="Schließen" onClick={onClose}><X size={18} strokeWidth={1.6} /></button></header><div className="body">{children}</div>{footer && <footer>{footer}</footer>}</div></>, document.body) }
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) { const r = useTrap(onClose); return createPortal(<><div className="veil !z-50" onClick={onClose} /><div ref={r} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className="dialog body outline-none"><h2 className="!text-[18px] mb-2">{title}</h2>{children}</div></>, document.body) }
/** Rückfrage. Mit „type“ muss ein Text genau eingegeben werden. */
export function Confirm({ title, text, action, danger, type, onYes, onClose }: { title: string; text: ReactNode; action: string; danger?: boolean; type?: string; onYes: (typed: string) => Promise<unknown>; onClose: () => void }) {
  const [v, set] = useState(''); const { busy, run } = useDo()
  return <Dialog title={title} onClose={onClose}><div className="dim leading-relaxed mb-5">{text}</div>{type && <Input label={`Zur Bestätigung „${type}“ eingeben`} value={v} set={set} autoComplete="off" autoCapitalize="off" spellCheck={false} />}<div className="flex justify-end gap-2 mt-2"><button className="btn" onClick={onClose}>Abbrechen</button><button className={`btn ${danger ? 'rust' : 'main'}`} disabled={busy || (!!type && v.trim().toLowerCase() !== type.toLowerCase())} onClick={() => void run(async () => { await onYes(v); onClose() })}>{action}</button></div></Dialog>
}
export interface Col<T> { k: string; label: string; cell: (r: T) => ReactNode; r?: boolean; sort?: boolean; small?: boolean }
export function Table<T extends object>({ cols, rows, open, sort, setSort, id }: { cols: Col<T>[]; rows: T[]; open?: (r: T) => void; sort?: [string, 'asc' | 'desc']; setSort?: (s: [string, 'asc' | 'desc']) => void; id?: (r: T) => string }) {
  return <div className="wrap"><table><thead><tr>{cols.map(c => <th key={c.k} className={`${c.r ? 'r' : ''} ${c.small ? 'hide-s' : ''}`} aria-sort={sort?.[0] === c.k ? (sort[1] === 'asc' ? 'ascending' : 'descending') : undefined}>{c.sort && setSort ? <button className="inline-flex items-center gap-1" onClick={() => setSort([c.k, sort?.[0] === c.k && sort[1] === 'desc' ? 'asc' : 'desc'])}>{c.label}{sort?.[0] === c.k && (sort[1] === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}</button> : c.label}</th>)}</tr></thead>
    <tbody>{rows.map((r, i) => <tr key={id ? id(r) : String((r as { id?: unknown }).id ?? i)} {...(open ? { tabIndex: 0, onClick: () => open(r), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter') open(r) } } : {})}>{cols.map(c => <td key={c.k} className={`${c.r ? 'r' : ''} ${c.small ? 'hide-s' : ''}`}>{c.cell(r)}</td>)}</tr>)}</tbody></table></div>
}

/* ---------- Diagramme ---------- */
export type Pt = [string, number | null]
export type Step = 'hour' | 'day' | 'week' | 'month'
export const stamp = (t: string, s: Step, long = false) => { const d = new Date(t); return s === 'hour' ? d.toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit' }) + (long ? `, ${d.toLocaleDateString('de-AT', { day: 'numeric', month: 'short' })}` : '') : s === 'month' ? d.toLocaleDateString('de-AT', { month: long ? 'long' : 'short', year: 'numeric' }) : `${s === 'week' && long ? 'Woche ab ' : ''}${d.toLocaleDateString('de-AT', { day: 'numeric', month: 'short', ...(long ? { year: 'numeric' } : {}) })}` }
const nice = (m: number) => { if (m <= 4) return Math.max(1, Math.ceil(m)); const p = 10 ** Math.floor(Math.log10(m)); return [1, 2, 2.5, 5, 10].map(x => x * p).find(x => x >= m)! }
/** Balken für Anzahlen, Linie für Mittelwerte. Der vorherige Zeitraum liegt als feine Linie dahinter. */
export function Chart({ pts, before, step, line, unit = '', label, h = 264 }: { pts: Pt[]; before?: Pt[] | null; step: Step; line?: boolean; unit?: string; label: string; h?: number }) {
  const box = useRef<HTMLDivElement>(null); const [w, setW] = useState(600); const [at, setAt] = useState<number | null>(null)
  useEffect(() => { const o = new ResizeObserver(e => setW(e[0].contentRect.width)); o.observe(box.current!); return () => o.disconnect() }, [])
  const n = pts.length; const max = nice(Math.max(1, ...pts.map(p => p[1] ?? 0), ...(before ?? []).map(p => p[1] ?? 0))); const L = 34; const B = 26; const T = 10; const iw = Math.max(1, w - L); const ih = h - B - T; const bw = iw / n; const x = (i: number) => L + bw * (i + 0.5); const y = (v: number) => T + ih - (v / max) * ih
  const path = (l: Pt[]) => { let d = ''; let on = false; l.slice(0, n).forEach((p, i) => { if (p[1] == null) { on = false; return } d += `${on ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p[1]).toFixed(1)}`; on = true }); return d }
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(iw / 78)))); const move = (cx: number) => { const r = box.current!.getBoundingClientRect(); const i = Math.floor((cx - r.left - L) / bw); setAt(i >= 0 && i < n ? i : null) }
  const total = pts.reduce((a, p) => a + (p[1] ?? 0), 0)
  return <div ref={box} className="relative select-none" style={{ height: h }} onPointerMove={e => move(e.clientX)} onPointerDown={e => move(e.clientX)} onPointerLeave={() => setAt(null)}>
    <svg width={w} height={h} role="img" tabIndex={0} aria-label={`${label}, ${n} Werte${line ? '' : `, zusammen ${nf(total)}`}`} onKeyDown={e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); setAt(a => Math.min(n - 1, Math.max(0, (a ?? (e.key === 'ArrowRight' ? -1 : n)) + (e.key === 'ArrowRight' ? 1 : -1)))) } }} onBlur={() => setAt(null)}>
      {[0, 0.5, 1].filter(f => max > 1 || f !== 0.5).map(f => <g key={f}><line x1={L} x2={w} y1={y(max * f)} y2={y(max * f)} stroke="var(--line)" /><text x={0} y={y(max * f) + 4} fill="var(--ink-3)" fontSize="11.5" fontFamily="var(--font-mono)">{nf(max * f, 1)}</text></g>)}
      {pts.map((p, i) => i % every === 0 && x(i) < w - 24 ? <text key={i} x={x(i)} y={h - 6} textAnchor={i === 0 ? 'start' : 'middle'} dx={i === 0 ? -Math.min(bw / 2, 14) : 0} fill="var(--ink-3)" fontSize="12">{stamp(p[0], step)}</text> : null)}
      {at != null && <rect x={L + bw * at} y={T} width={bw} height={ih} fill="rgba(233,232,225,.045)" />}
      {before && <path d={path(before)} fill="none" stroke="var(--sand)" strokeOpacity=".5" strokeWidth="1.25" strokeDasharray="3 3" />}
      {line ? <><path d={path(pts)} fill="none" stroke="var(--sage)" strokeWidth="1.75" strokeLinejoin="round" />{pts.map((p, i) => p[1] != null && (n <= 40 || i === at) ? <circle key={i} cx={x(i)} cy={y(p[1])} r={i === at ? 4 : 2.5} fill="var(--sage)" /> : null)}</> : pts.map((p, i) => p[1] ? <rect key={i} x={x(i) - Math.max(1, Math.min(13, bw * 0.34))} width={Math.max(2, Math.min(26, bw * 0.68))} y={y(p[1])} height={Math.max(1.5, T + ih - y(p[1]))} rx={Math.min(2, bw / 5)} fill="var(--sage)" fillOpacity={at == null || at === i ? 1 : 0.55} /> : null)}
    </svg>
    {at != null && pts[at] && <div className="tip" role="status" style={{ top: 4, ...(x(at) > w / 2 ? { right: w - x(at) + 12 } : { left: x(at) + 12 }) }}><div className="sub">{stamp(pts[at][0], step, true)}</div><div className="mt-0.5"><span className="dot mr-2 align-middle" style={{ background: 'var(--sage)' }} />{pts[at][1] == null ? 'keine Werte' : `${nf(pts[at][1], 1)}${unit}`}</div>{before?.[at] && <div className="dim"><span className="dot mr-2 align-middle" style={{ background: 'var(--sand)' }} />{before[at][1] == null ? 'keine Werte' : `${nf(before[at][1], 1)}${unit}`} davor</div>}</div>}
  </div>
}
/** Waagrechte Balken mit Beschriftung */
export function Bars({ rows, total, unit = '' }: { rows: [string, number, string?][]; total?: number; unit?: string }) { const max = Math.max(1, ...rows.map(r => r[1])); return <div className="grid gap-3">{rows.map(([l, n, x]) => <div key={l}><div className="flex gap-3 mb-1.5"><span className="flex-1 truncate">{l}</span><span className="mono">{nf(n)}{unit}</span>{(total || x) && <span className="sub w-[62px] text-right">{x ?? pct(n, total!)}</span>}</div><div className="h-[3px] rounded-full bg-[rgba(233,232,225,.07)]"><div className="h-full rounded-full bg-[var(--sage)]" style={{ width: `${(n / max) * 100}%` }} /></div></div>)}</div> }

/* ---------- Zeitraum ---------- */
export type Range = { k: string; from: string | null; to: string | null }
const DAY = 864e5
export const RANGES = [['24h', '24 h', 1], ['7d', '7 Tage', 7], ['30d', '30 Tage', 30], ['90d', '90 Tage', 90], ['1y', 'Jahr', 365], ['all', 'Gesamt', 0], ['own', 'Eigener', 0]] as const
export const range = store<Range>({ k: '30d', from: null, to: null })
/** Auf volle Minuten gerundet, damit sich die Abfrage nicht bei jedem Zeichnen ändert */
export const span = (r: Range): Record<string, unknown> => { const d = RANGES.find(x => x[0] === r.k)![2]; const tz = Intl.DateTimeFormat().resolvedOptions().timeZone; const now = Math.floor(Date.now() / 6e4) * 6e4 + 6e4; const at = now; if (r.k === 'own') return { tz, from: r.from ? new Date(`${r.from}T00:00`).toISOString() : null, at, to: r.to ? new Date(Date.parse(`${r.to}T00:00`) + DAY).toISOString() : null }; return d ? { tz, at, from: new Date(now - d * DAY).toISOString() } : { tz, at } }
export function RangePick() { const r = useStore(range); const today = new Date().toISOString().slice(0, 10); return <><Seg label="Zeitraum" value={r.k} set={k => range.set({ ...r, k, ...(k === 'own' && !r.from ? { from: new Date(Date.now() - 13 * DAY).toISOString().slice(0, 10), to: today } : {}) })} options={RANGES.map(x => [x[0], x[1]] as const)} />{r.k === 'own' && <span className="flex gap-2 items-center"><input type="date" aria-label="Von" className="field !w-auto" max={r.to ?? today} value={r.from ?? ''} onChange={e => e.target.value && range.set({ ...r, from: e.target.value })} /><span className="sub">bis</span><input type="date" aria-label="Bis" className="field !w-auto" min={r.from ?? undefined} max={today} value={r.to ?? ''} onChange={e => e.target.value && range.set({ ...r, to: e.target.value })} /></span>}</> }
/** Jede Minute neu zeichnen, damit der Zeitraum mitläuft */
export function useMinute() { const [, set] = useState(0); useEffect(() => { const t = setInterval(() => { if (!document.hidden) set(n => n + 1) }, 60e3); return () => clearInterval(t) }, []) }
