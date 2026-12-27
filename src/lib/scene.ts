import type { Slide } from './recap'
import { MONTHS } from './recap'
import { num } from './format'

/* Zeichnet die Rückblicke. Dieselbe Szene läuft am Bildschirm, im Bildexport und im Video. */
export const SW = 1080
type C = CanvasRenderingContext2D
interface Pal { bg: string; fg: string; ac: string; dim: string; photo?: string; tint?: string }
export interface Look { concept: 0 | 1 | 2 | 3; pals: Pal[]; calm: boolean }
const P = (bg: string, fg: string, ac: string, dim: string, photo?: string): Pal => ({ bg, fg, ac, dim, photo })
/** Jedes Jahr ein anderes Konzept: Schichten, Kreis, Ring, Grat. Feste Farbfolgen, keine Verläufe. */
const YEAR: Pal[][] = [
  [P('#1d2320', '#efebdf', '#c98a5e', '#aeb0a3', 'alpine'), P('#b8b3a2', '#181b17', '#7e4430', '#4c4c43'), P('#36432f', '#ebe7d9', '#c9b27e', '#b3b69f'), P('#8c4a34', '#f3eadb', '#1b1d19', '#e3c0ab'), P('#151819', '#e7e5dc', '#93a9b0', '#a9aca8'), P('#8fa0a1', '#14181a', '#f2ecdd', '#2f3a3c'), P('#262b22', '#ece8da', '#b79a63', '#b0b2a0', 'forest')],
  [P('#22292c', '#ebe9e0', '#d0a36a', '#a9b0b1', 'forest'), P('#d0a36a', '#1a1b18', '#5b3322', '#4b3c2a'), P('#283a42', '#e9e8df', '#c9beA2', '#a9b8bd'), P('#a7ab93', '#171a15', '#5a4632', '#3f4437'), P('#171615', '#ece6d8', '#b5563a', '#b3aca0'), P('#5b3322', '#f2e8d8', '#d0a36a', '#d8bba6'), P('#20262a', '#ebe9e0', '#8fa9b3', '#a9b0b1', 'alpine')],
  [P('#191c1b', '#eeece4', '#8fa58c', '#a7ada6', 'obsidian'), P('#8fa58c', '#141815', '#f0ead9', '#33402f'), P('#2c2f36', '#eae8e1', '#c7a98b', '#abaeb6'), P('#c7a98b', '#1b1a17', '#43324a', '#54473a'), P('#43324a', '#f0e8e4', '#c7a98b', '#c2b0c4'), P('#121514', '#e8e6dd', '#b86f4c', '#a7aaa5'), P('#20302b', '#ebe8dc', '#8fa58c', '#a7b5ab', 'forest')],
  [P('#23262a', '#ecebe4', '#a4b7bd', '#abb0b3', 'alpine'), P('#a4b7bd', '#14191c', '#7a3f2f', '#36454b'), P('#4a4633', '#eee9d8', '#c2a45c', '#bdb89d'), P('#c2a45c', '#1a1915', '#2c3b3d', '#4e4225'), P('#2c3b3d', '#eae8dd', '#c97f59', '#a9b7b8'), P('#17191b', '#e9e7df', '#a4b7bd', '#a9acae'), P('#33291f', '#eee7da', '#c97f59', '#bcae9d', 'obsidian')],
]
/** Monate: ruhiger, je Jahreszeit ein eigener Ton und Bildausschnitt */
const MONTH: Pal[] = [P('#232b31', '#eceae3', '#a9bfc8', '#b3bcc0', 'alpine'), P('#2a2c30', '#eceae3', '#b9b4c4', '#b6b6ba', 'alpine'), P('#272e29', '#ecebe0', '#b0bd98', '#b3b9ac', 'forest'), P('#29332a', '#ecebe0', '#a9c08d', '#b2bcab', 'forest'), P('#2a3a2b', '#edebdd', '#bccb8a', '#b3bfa9', 'forest'), P('#35382a', '#efeadb', '#d3c07b', '#bebca6', 'ride'), P('#3b3324', '#f1e9d8', '#dcb56c', '#c5b89f', 'ride'), P('#3d2f25', '#f1e8da', '#d69b67', '#c6b3a1', 'ride'), P('#38302a', '#efe8dc', '#c9a27c', '#bfb3a6', 'run'), P('#392920', '#f0e6da', '#cf8456', '#c4afa1', 'run'), P('#26292b', '#eae8e2', '#a8a08f', '#b1b2b1', 'run'), P('#1f2823', '#ebe9df', '#c1a878', '#acb3a9', 'forest')]
export const yearLook = (y: number): Look => ({ concept: (((y - 2026) % 4) + 4) % 4 as Look['concept'], pals: YEAR[(((y - 2026) % 4) + 4) % 4], calm: false })
export const monthLook = (m: number): Look => ({ concept: 0, pals: [MONTH[m]], calm: true })
const ORDER: Record<string, number> = { intro: 0, count: 1, time: 4, month: 2, top: 3, heavy: 5, stronger: 1, faster: 1, fast: 3, records: 4, route: 6, rhythm: 2, weeks: 5, fact: 3, type: 1, overview: 4, outro: 2 }

/* ---------- Werkzeug ---------- */
const clamp = (x: number) => Math.min(1, Math.max(0, x)); const eo = (x: number) => 1 - (1 - clamp(x)) ** 4; const at = (t: number, a: number, d = 0.9) => eo((t - a) / d)
const M = 78
interface O { size: number; w?: number; tr?: number; al?: 'l' | 'r' | 'c'; c?: string }
const font = (size: number, w: number) => `${w} ${size}px "DM Sans Variable", system-ui, sans-serif`
const cache = new Map<string, number[]>()
/** Zeichenpositionen mit Unterschneidung, damit enge Laufweiten in jedem Browser gleich aussehen */
function adv(x: C, s: string, size: number, w: number, tr: number): number[] { const k = `${s}|${w}|${tr}`; let a = cache.get(k); if (!a) { x.font = font(200, w); a = [0]; for (let i = 1; i <= s.length; i++) a.push(x.measureText(s.slice(0, i)).width + tr * 200 * i); if (cache.size > 900) cache.clear(); cache.set(k, a) } return a.map(v => (v * size) / 200) }
const width = (x: C, s: string, size: number, w = 560, tr = -0.045) => { const a = adv(x, s, size, w, tr); return a[a.length - 1] - tr * size }
function T(x: C, s: string, px: number, py: number, o: O) { const w = o.w ?? 560; const tr = o.tr ?? (o.size > 70 ? -0.045 : -0.015); const a = adv(x, s, o.size, w, tr); const full = a[a.length - 1] - tr * o.size; const x0 = o.al === 'r' ? px - full : o.al === 'c' ? px - full / 2 : px; x.font = font(o.size, w); x.textAlign = 'left'; if (o.c) x.fillStyle = o.c; if (Math.abs(tr) < 0.004) x.fillText(s, x0, py); else for (let i = 0; i < s.length; i++) x.fillText(s[i], x0 + a[i], py) }
const fit = (x: C, s: string, max: number, cap: number, w = 560, tr = -0.045) => Math.min(cap, (max / width(x, s, 100, w, tr)) * 100)
function wrap(x: C, s: string, size: number, max: number, w = 440): string[] { const out: string[] = []; let l = ''; for (const q of s.split(' ')) { const n = l ? `${l} ${q}` : q; if (l && width(x, n, size, w, -0.015) > max) { out.push(l); l = q } else l = n } if (l) out.push(l); return out }
/** Text steigt hinter einer unsichtbaren Kante hoch */
function rise(x: C, s: string, px: number, py: number, o: O, p: number) { if (p <= 0) return; if (p >= 1) return T(x, s, px, py, o); x.save(); x.beginPath(); x.rect(-SW, py - o.size * 0.98, SW * 3, o.size * 1.26); x.clip(); T(x, s, px, py + (1 - p) * o.size * 1.15, o); x.restore() }
function para(x: C, s: string, px: number, py: number, size: number, c: string, p: number, max = SW - 2 * M) { if (!s || p <= 0) return py; x.globalAlpha = p; wrap(x, s, size, max).forEach((l, i) => T(x, l, px, py + i * size * 1.32, { size, w: 440, tr: -0.015, c })); x.globalAlpha = 1; return py + wrap(x, s, size, max).length * size * 1.32 }
const rr = (x: C, a: number, b: number, w: number, h: number, r: number) => { x.beginPath(); x.roundRect(a, b, w, h, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2)) }
const rnd = (s: number) => { let a = (s * 2654435761) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }

/* ---------- Bilder und Gründe ---------- */
export interface Assets { img: Record<string, HTMLImageElement>; grain: HTMLImageElement | null }
const FILES: Record<string, string> = { alpine: 'bg/alpine.webp', forest: 'bg/forest.webp', obsidian: 'bg/obsidian.webp', concrete: 'bg/concrete.webp', run: 'bg/t-run.webp', ride: 'bg/t-ride.webp', strength: 'bg/t-strength.webp', stone: 'bg/t-stone.webp' }
export async function loadAssets(keys: string[], asset: (p: string) => string): Promise<Assets> {
  const one = (src: string) => new Promise<HTMLImageElement | null>(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src })
  const l = await Promise.all([...new Set(keys)].filter(k => FILES[k]).map(async k => [k, await one(asset(FILES[k]))] as const)); const grain = await one(asset('bg/grain.png'))
  await Promise.all([440, 560, 640].map(w => document.fonts.load(font(100, w), 'RØK 0123').catch(() => [])))
  return { img: Object.fromEntries(l.filter((x): x is [string, HTMLImageElement] => !!x[1])), grain }
}
export const photosOf = (l: Look) => l.pals.map(p => p.photo).filter((x): x is string => !!x)
const grounds = new Map<string, HTMLCanvasElement>()
/** Körniges Foto in einer Farbe oder ruhige Farbfläche, einmal vorgerechnet */
function ground(p: Pal, H: number, a: Assets, calm: boolean): HTMLCanvasElement {
  const key = `${p.bg}${p.photo}${H}${calm}${!!(p.photo && a.img[p.photo])}`; const old = grounds.get(key); if (old) return old
  const c = document.createElement('canvas'); c.width = SW; c.height = H; const x = c.getContext('2d')!; x.fillStyle = p.bg; x.fillRect(0, 0, SW, H); const i = p.photo ? a.img[p.photo] : undefined
  if (i) { const s = Math.max(SW / i.width, H / i.height); x.globalAlpha = calm ? 0.62 : 0.86; x.drawImage(i, (SW - i.width * s) / 2, (H - i.height * s) / 2, i.width * s, i.height * s); x.globalAlpha = 1; x.globalCompositeOperation = 'color'; x.fillStyle = p.bg; x.fillRect(0, 0, SW, H); if (calm) { x.globalAlpha = 0.5; x.fillStyle = p.ac; x.fillRect(0, 0, SW, H); x.globalAlpha = 1 } x.globalCompositeOperation = 'multiply'; x.fillStyle = calm ? '#8c8c88' : '#96968f'; x.fillRect(0, 0, SW, H); x.globalCompositeOperation = 'source-over' }
  if (a.grain) { x.globalCompositeOperation = 'overlay'; x.globalAlpha = i ? 0.3 : 0.2; x.fillStyle = x.createPattern(a.grain, 'repeat')!; x.fillRect(0, 0, SW, H); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over' }
  if (grounds.size > 12) grounds.clear(); grounds.set(key, c); return c
}
export const clearGrounds = () => grounds.clear()
const marks = new Map<string, HTMLCanvasElement>()
/** Kleine Wortmarke. Der Ring des Ø wird vom Schrägstrich sauber durchtrennt. */
function wordmark(x: C, px: number, py: number, h: number, c: string) {
  let m = marks.get(c); if (!m) { m = document.createElement('canvas'); m.width = 472; m.height = 200; const o = m.getContext('2d')!; o.scale(1.94, 1.94); o.translate(2, 1.5); o.strokeStyle = c; o.lineWidth = 14; o.beginPath(); o.arc(118, 50, 43, 0, 7); o.stroke(); o.globalCompositeOperation = 'destination-out'; o.lineWidth = 21; o.beginPath(); o.moveTo(88, 108); o.lineTo(148, -8); o.stroke(); o.globalCompositeOperation = 'source-over'; o.lineWidth = 9; o.beginPath(); o.moveTo(92, 100); o.lineTo(144, 0); o.stroke(); o.lineWidth = 14; o.stroke(new Path2D('M7 100V7h27a21.5 21.5 0 0 1 0 43H7M33 50l23 50')); o.stroke(new Path2D('M181 0v100M228 0l-36 50 36 50')); marks.set(c, m) }
  x.drawImage(m, px, py, h * 2.36, h)
}

/* ---------- Abstrakte Formen je Jahreskonzept ---------- */
function motif(x: C, H: number, t: number, p: Pal, k: Look['concept'], pr: number) {
  x.save(); x.fillStyle = p.ac; x.strokeStyle = p.ac
  if (k === 0) { const r = rnd(7); for (let i = 0; i < 5; i++) { const h = 34 + r() * 120; const y = H * 0.2 + i * H * 0.075 + Math.sin(t * 0.5 + i) * 8; const w = SW * (0.45 + r() * 0.8) * pr; x.globalAlpha = 0.9 - i * 0.13; x.beginPath(); const e = r() * 40; x.moveTo(SW, y); x.lineTo(SW - w, y + e); x.lineTo(SW - w + 30, y + h * 0.6); x.lineTo(SW, y + h); x.fill() } }
  else if (k === 1) { x.beginPath(); x.arc(SW * 0.68, H * 0.34 + (1 - pr) * 700 - t * 7, SW * 0.4, 0, 7); x.fill() }
  else if (k === 2) { x.lineWidth = 120; x.translate(SW * 0.62, H * 0.33); x.rotate(t * 0.03); x.beginPath(); x.arc(0, 0, SW * 0.42, -1.05, -1.05 + 2.55 * pr); x.stroke(); x.beginPath(); x.arc(0, 0, SW * 0.42, 2.09, 2.09 + 2.55 * pr); x.stroke(); x.lineWidth = 74; x.beginPath(); x.moveTo(-SW * 0.27 * pr, SW * 0.52 * pr); x.lineTo(SW * 0.27 * pr, -SW * 0.52 * pr); x.stroke() }
  else for (let l = 0; l < 3; l++) { const r = rnd(l + 3); x.globalAlpha = 0.35 + l * 0.3; x.beginPath(); x.moveTo(-60, H * 0.6); let q = 0; const base = H * (0.2 + l * 0.085) + (1 - pr) * 320; for (let i = 0; i <= 9; i++) { q += (r() - 0.5) * 190; x.lineTo((i / 9) * (SW + 160) - 60 - t * (4 + l * 5), base + q) } x.lineTo(SW + 60, H * 0.6); x.fill() }
  x.restore()
}

/* ---------- Seiten ---------- */
type D = { x: C; H: number; t: number; p: Pal; look: Look }
const head = ({ x, t, p, look }: D, s: string, top = 268) => { const size = look.calm ? 62 : 74; wrap(x, s, size, SW - 2 * M, 560).forEach((l, i) => rise(x, l, M, top + i * size * 1.08, { size, c: p.fg }, at(t, 0.15 + i * 0.08))) }
/** Schlusstext sitzt immer über der Wortmarke, das Große darüber */
const foot = ({ x, H }: D, line = '', size = 44) => H - 252 - Math.max(0, wrap(x, line, size, SW - 2 * M).length - 1) * size * 1.32
const last = (d: D, line: string, a: number, size = 44) => para(d.x, line, M, foot(d, line, size) + 26, size, d.p.fg, at(d.t, a))
function giant({ x, t, p, look }: D, s: string, y: number, unit = '', a = 0.3, max = SW - 2 * M) { const u = unit ? 0.3 : 0; const cap = look.calm ? 330 : 520; const us = 0.27; const size = unit ? Math.min(cap, (max / (width(x, s, 100, 600, -0.065) + 11 + width(x, unit, 100 * us))) * 100) : fit(x, s, max, cap, 600, -0.065); rise(x, s, M - size * 0.045, y, { size, w: 600, tr: -0.065, c: p.fg }, at(t, a)); if (u) { x.globalAlpha = at(t, a + 0.4); T(x, unit, M - size * 0.045 + width(x, s, size, 600, -0.065) + size * 0.11, y, { size: size * us, tr: -0.045, c: p.fg }); x.globalAlpha = 1 } return size }
const pull = (v: number, t: number, a = 0.35, d = 1.5) => v * at(t, a, d)

const DRAW: { [K in Slide['kind']]: (d: D, s: Extract<Slide, { kind: K }>) => void } = {
  intro(d, s) {
    const { x, H, t, p, look } = d; if (!look.calm) motif(x, H, t, p, look.concept, at(t, 0.1, 1.5)); let y = H - 212
    const sz = s.lines.map(l => fit(x, l, SW - 2 * M + 14, look.calm ? 250 : 330, 640, -0.06)); for (let i = s.lines.length - 1; i >= 0; i--) { rise(x, s.lines[i], M - sz[i] * 0.04, y, { size: sz[i], w: 640, tr: -0.06, c: p.fg }, at(t, 0.35 + i * 0.13, 1)); y -= sz[i] * 0.71 + 40 }
    x.globalAlpha = at(t, 0.9); T(x, s.name ? `${s.name},` : 'RØK Rückblick', M, 268, { size: 60, w: 480, tr: -0.02, c: p.fg }); T(x, s.small, M, 344, { size: 46, w: 440, tr: -0.015, c: p.dim }); x.globalAlpha = 1
  },
  outro(d, s) { DRAW.intro(d, { ...s, kind: 'intro', small: '' }); const { x, t, p } = d; para(x, s.small, M, 344, 42, p.dim, at(t, 1.1)) },
  count(d, s) {
    // Ein Strich je Einheit, in derselben Form wie die Wochenleiste der App
    const { x, H, t, p } = d; head(d, s.title); const n = s.value; const cols = Math.ceil(Math.sqrt(n * 2.5)); const top = 420; const area = H * 0.36; const rows = Math.ceil(n / cols); const gx = (SW - 2 * M) / cols; const gy = Math.min(area / rows, gx * 3); const live = Math.floor(n * at(t, 0.35, 2.2)); x.fillStyle = p.ac
    for (let i = 0; i < live; i++) { const w = gx * 0.42; rr(x, M + (i % cols) * gx, top + Math.floor(i / cols) * gy, w, gy * 0.74, w); x.fill() }
    giant(d, num(Math.round(pull(n, t)), 0), foot(d, s.line) - 70); last(d, s.line, 1)
  },
  time(d, s) {
    const { x, H, t, p, look } = d; head(d, s.title); const days = s.hours / 24; const n = Math.min(14, Math.ceil(Math.max(days, 0.15))); const R = Math.min(SW * 0.43, H * 0.212); const cx = SW / 2; const cy = H * 0.41; const w = Math.min(46, (R * 0.86) / n); x.lineCap = 'butt'
    for (let i = 0; i < n; i++) { const f = clamp((days / Math.max(1, days / 14)) - i); const r = R - i * w; const q = at(t, 0.3 + i * 0.09, 1.3); x.lineWidth = w * 0.62; x.strokeStyle = p.ac; x.globalAlpha = 0.18; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.stroke(); x.globalAlpha = 1; x.beginPath(); x.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f * q); x.stroke() }
    giant(d, num(Math.round(pull(s.hours, t)), 0), foot(d, s.line) - 70, s.hours < 1.5 ? 'Stunde' : 'Stunden', 0.3, look.calm ? SW * 0.76 : SW - 2 * M); last(d, s.line, 1)
  },
  months(d, s) {
    const { x, H, t, p } = d; head(d, s.title); const mx = Math.max(...s.bars, 1); const g = (SW - 2 * M) / 12; const base = H * 0.63; const h = H * 0.37
    s.bars.forEach((v, i) => { const q = at(t, 0.3 + i * 0.07, 1.1); const b = Math.max(10, (v / mx) * h * q); x.fillStyle = i === s.best ? p.ac : p.fg; x.globalAlpha = i === s.best ? 1 : v ? 0.34 : 0.15; rr(x, M + i * g + g * 0.09, base - b, g * 0.82, b, g); x.fill(); x.globalAlpha = i === s.best ? 1 : 0.7; T(x, MONTHS[i][0], M + i * g + g / 2, base + 56, { size: 34, w: 460, al: 'c', c: p.fg, tr: 0 }) }); x.globalAlpha = 1
    const size = fit(x, s.big, SW - 2 * M, 250, 600, -0.055); rise(x, s.big, M - size * 0.04, foot(d, s.line) - 60, { size, w: 600, tr: -0.055, c: p.fg }, at(t, 1.2)); last(d, s.line, 1.5)
  },
  list(d, s) {
    const { x, H, t, p, look } = d; head(d, s.title); const n = s.items.length; const caps = look.calm ? [92, 80, 72, 66, 62, 60] : [178, 122, 104, 92, 84, 78]; const sizes = s.items.map(([a, b], i) => fit(x, a, SW - 2 * M - (b ? 40 + width(x, b, 52, 480, -0.015) : 0), caps[i] ?? 64, 560)); const tot = sizes.reduce((a, b) => a + b * 1.12 + 50, 0); let y = Math.max(440, H * 0.5 - tot / 2)
    s.items.forEach(([a, b], i) => { const q = at(t, 0.35 + i * 0.14); y += sizes[i] * 0.95; rise(x, a, M - sizes[i] * 0.03, y, { size: sizes[i], c: i === 0 && !look.calm ? p.ac : p.fg }, q); x.globalAlpha = q; if (b) T(x, b, SW - M, y, { size: 52, w: 480, tr: -0.015, al: 'r', c: p.fg }); if (i < n - 1) { x.fillStyle = p.fg; x.globalAlpha = 0.22 * q; x.fillRect(M, y + sizes[i] * 0.2 + 22, (SW - 2 * M) * q, 2) } x.globalAlpha = 1; y += sizes[i] * 0.17 + 50 })
    last(d, s.line, 1.2)
  },
  heavy(d, s) {
    // Ein Block je Vergleichsstück, fällt auf den Boden der Fläche
    const { x, H, t, p } = d; head(d, s.title); const n = Math.min(60, s.n); const cols = n <= 3 ? n : n <= 9 ? 3 : n <= 20 ? 4 : n <= 36 ? 6 : 10; const g = (SW - 2 * M) / cols; const floor = H * 0.6; const h = Math.min(g * 0.72, (H * 0.35) / Math.ceil(n / cols)); x.fillStyle = p.ac
    for (let i = 0; i < n; i++) { const a = 0.35 + (i / n) * 1.3; const f = clamp((t - a) / 0.42); if (!f) continue; const y1 = floor - (Math.floor(i / cols) + 1) * h; const y = -h + (y1 + h) * f * f; rr(x, M + (i % cols) * g + 4, y + 4, g - 8, h - 8, 10); x.fill() }
    giant(d, num(Math.round(pull(s.tons, t, 0.4, 1.7)), 0), foot(d, s.line) - 70, 'Tonnen'); last(d, s.line, 1.3)
  },
  change(d, s) {
    const { x, H, t, p, look } = d; head(d, s.title); const W2 = SW - 2 * M; const y = H * 0.33; const h = look.calm ? 118 : 158; const f = s.from / s.to
    const bar = (yy: number, w: number, c: string, tc: string, l: string, q: number) => { x.fillStyle = c; rr(x, M, yy, Math.max(h, w * q), h, 26); x.fill(); x.save(); rr(x, M, yy, Math.max(h, w * q), h, 26); x.clip(); T(x, l, M + 34, yy + h * 0.66, { size: h * 0.46, w: 560, c: tc }); x.restore() }
    x.globalAlpha = 0.36; bar(y, W2 * f, p.fg, p.bg, '', at(t, 0.3)); x.globalAlpha = at(t, 0.5); T(x, `${num(s.from)} ${s.unit}`, M + 34, y + h * 0.66, { size: h * 0.46, c: p.fg }); x.globalAlpha = 1; bar(y + h + 18, W2, p.ac, p.bg, `${num(s.to)} ${s.unit}`, at(t, 0.6, 1.4))
    const nm = fit(x, s.name, W2, look.calm ? 84 : 96); T(x, s.name, M, y + 2 * h + 130, { size: nm, c: p.fg }); giant(d, `+${num(Math.round(pull(s.pct, t, 0.7)), 0)} %`, foot(d, s.line) - 70, '', 0.7); last(d, s.line, 1.3)
  },
  route(d, s) {
    const { x, H, t, p } = d; head(d, s.title); const q = at(t, 0.3, 2.6); const r = rnd(Math.round(s.km)); const pts: [number, number][] = []; const y0 = H * 0.6; const y1 = H * 0.23
    for (let i = 0; i <= 60; i++) { const f = i / 60; pts.push([M + 20 + f * (SW - 2 * M - 40) + Math.sin(f * 9 + r()) * 34, y0 + (y1 - y0) * (f + Math.sin(f * 7) * 0.075) + Math.sin(f * 23) * 14]) }
    x.lineWidth = 12; x.lineJoin = x.lineCap = 'round'; x.strokeStyle = p.fg; x.globalAlpha = 0.25; x.beginPath(); pts.forEach((a, i) => (i ? x.lineTo(...a) : x.moveTo(...a))); x.stroke(); x.globalAlpha = 1; x.strokeStyle = p.ac; x.beginPath(); const e = q * 60; for (let i = 0; i <= Math.floor(e); i++) (i ? x.lineTo(...pts[i]) : x.moveTo(...pts[i])); x.stroke()
    const dot = (a: [number, number], c: string) => { x.fillStyle = p.bg; x.strokeStyle = c; x.lineWidth = 9; x.beginPath(); x.arc(a[0], a[1], 17, 0, 7); x.fill(); x.stroke() }; dot(pts[0], p.fg); if (s.b && q > s.frac) { const b = pts[Math.round(s.frac * 60)]; dot(b, p.ac); T(x, s.b, Math.min(SW - M, b[0] + 10), b[1] - 50, { size: 50, al: b[0] > SW * 0.6 ? 'r' : 'l', c: p.fg }) } if (s.a) T(x, s.a, pts[0][0] - 10, pts[0][1] + 84, { size: 50, c: p.fg })
    giant(d, num(Math.round(pull(s.km, t, 0.4, 2)), 0), foot(d, s.line) - 70, 'km'); last(d, s.line, 1.6)
  },
  rhythm(d, s) {
    const { x, H, t, p } = d; head(d, s.title); const cx = SW / 2; const cy = H * 0.43; const mx = Math.max(...s.hours, 1); const r0 = 210; const R = Math.min(SW * 0.455, H * 0.25); x.lineCap = 'round'
    s.hours.forEach((v, h) => { const a = (h / 24) * Math.PI * 2 - Math.PI / 2; const q = at(t, 0.3 + h * 0.035, 1); const l = r0 + 14 + (R - r0 - 14) * (v / mx) * q; x.lineWidth = 42; x.strokeStyle = v === mx ? p.ac : p.fg; x.globalAlpha = v === mx ? 1 : v ? 0.42 : 0.12; x.beginPath(); x.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); x.lineTo(cx + Math.cos(a) * l, cy + Math.sin(a) * l); x.stroke() }); x.globalAlpha = 0.85
    ;[['0', 0], ['6', 6], ['12', 12], ['18', 18]].forEach(([l, h]) => { const a = (+h / 24) * Math.PI * 2 - Math.PI / 2; T(x, String(l), cx + Math.cos(a) * 138, cy + Math.sin(a) * 138 + 14, { size: 42, w: 460, al: 'c', tr: 0, c: p.fg }) }); x.globalAlpha = 1
    const size = fit(x, s.big, SW - 2 * M, 220, 600, -0.055); rise(x, s.big, M - size * 0.03, foot(d, s.line) - 70, { size, w: 600, tr: -0.055, c: p.fg }, at(t, 1)); last(d, s.line, 1.3)
  },
  weeks(d, s) {
    const { x, H, t, p } = d; head(d, s.title); const cols = 9; const g = (SW - 2 * M) / cols; const h = Math.min(g, (H * 0.36) / Math.ceil(s.on.length / cols)); const top = H * 0.225
    s.on.forEach((v, i) => { const q = at(t, 0.25 + i * 0.022, 0.6); const run = i >= s.from && i < s.from + s.len; x.fillStyle = run ? p.ac : p.fg; x.globalAlpha = q * (run ? 1 : v ? 0.5 : 0.14); rr(x, M + (i % cols) * g + 5, top + Math.floor(i / cols) * h + 5, g - 10, h - 10, 18); x.fill() }); x.globalAlpha = 1
    const size = fit(x, s.big, SW - 2 * M, 220, 600, -0.055); rise(x, s.big, M - size * 0.03, foot(d, s.line) - 70, { size, w: 600, tr: -0.055, c: p.fg }, at(t, 1)); last(d, s.line, 1.3)
  },
  fact(d, s) {
    const { x, H, t, p, look } = d; head(d, s.title); const one = fit(x, s.big, SW - 2 * M, 420, 620, -0.06); const l = one > 118 ? [s.big] : wrap(x, s.big, 150, SW - 2 * M, 620); const size = Math.min(look.calm ? 190 : 420, ...l.map(q => fit(x, q, SW - 2 * M, 420, 620, -0.06))); let y = H * 0.5 - ((l.length - 1) * size) / 2 + size * 0.3
    l.forEach((q, i) => { rise(x, q, M - size * 0.04, y, { size, w: 620, tr: -0.06, c: p.fg }, at(t, 0.35 + i * 0.12, 1)); y += size * 0.98 }); x.fillStyle = p.ac; x.fillRect(M, y - size * 0.98 + size * 0.24 + 26, (SW - 2 * M) * at(t, 0.7, 1.2), 14); para(x, s.line, M, y - size * 0.98 + size * 0.24 + 130, 52, p.fg, at(t, 1))
  },
  type(d, s) {
    const { x, H, t, p, look } = d; emblem(x, H, t, p, s.name); head(d, s.title); const words = s.name.split(' '); const lines = words.length > 2 && words[0] === 'THE' ? [`THE ${words[1]}`, words.slice(2).join(' ')] : words; const sz = lines.map(l => fit(x, l, SW - 2 * M + 10, 300, 660, -0.06)); let y = foot(d) - 250
    for (let i = lines.length - 1; i >= 0; i--) { rise(x, lines[i], M - sz[i] * 0.03, y, { size: sz[i], w: 660, tr: -0.06, c: p.fg }, at(t, 0.8 + i * 0.13, 1)); y -= sz[i] * 0.71 + 36 } const b = para(x, s.line, M, foot(d) - 150, 48, p.fg, at(t, 1.3)); x.globalAlpha = at(t, 1.6); T(x, s.traits.join(', '), M, b + 22, { size: 38, w: 440, c: p.dim }); x.globalAlpha = 1; void look
  },
  versus(d, s) {
    const { x, H, t, p } = d; head(d, s.title); const g = Math.min(250, (H * 0.5) / s.rows.length); let y = H * 0.5 - ((s.rows.length - 1) * g) / 2 + 20
    s.rows.forEach(([l, a, b], i) => { const q = at(t, 0.35 + i * 0.15); x.globalAlpha = q; T(x, l, M, y - 82, { size: 40, w: 440, c: p.dim }); T(x, a, M, y + 14, { size: 84, w: 480, c: p.dim }); T(x, b, SW - M, y + 14, { size: 116, al: 'r', c: p.fg }); x.fillStyle = p.fg; x.globalAlpha = q * 0.2; if (i < s.rows.length - 1) x.fillRect(M, y + 64, SW - 2 * M, 2); x.globalAlpha = 1; y += g })
  },
  covers(d, s) {
    // Cover des Jahres als Wand. Jedes fährt für sich an seinen Platz.
    const { x, H, t, p } = d; head(d, s.title); const n = s.imgs.length; const cols = n === 1 ? 1 : n <= 4 ? 2 : 3; const gap = 18; const top = 400; const max = foot(d, s.line) - 90 - top; const rows = Math.ceil(n / cols); const w = Math.min((SW - 2 * M - gap * (cols - 1)) / cols, ((max - gap * (rows - 1)) / rows) * 0.8, n === 1 ? 760 : SW); const h = w * 1.25
    s.imgs.forEach((im, i) => { const q = at(t, 0.3 + i * 0.12, 1.1); if (!q) return; const cx = M + (i % cols) * (w + gap); const cy = top + Math.floor(i / cols) * (h + gap) + (1 - q) * 260; x.save(); x.globalAlpha = q; const z = 1.12 - 0.12 * q; x.beginPath(); x.rect(cx, cy, w, h); x.clip(); x.drawImage(im, cx - (w * (z - 1)) / 2, cy - (h * (z - 1)) / 2, w * z, h * z); x.restore() }); void H; void p; last(d, s.line, 1.1)
  },
  overview(d, s) {
    const { x, H, t, p, look } = d; const top = look.calm ? 330 : 520; const sz = fit(x, s.title, SW - 2 * M + 20, look.calm ? 170 : 470, 660, -0.07); if (!look.calm) { x.save(); x.globalAlpha = 0.9; x.fillStyle = p.ac; x.fillRect(0, 0, SW, top + 70); x.restore() }
    rise(x, s.title, M - sz * 0.05, top, { size: sz, w: 660, tr: -0.07, c: look.calm ? p.fg : p.bg }, at(t, 0.1)); const y0 = top + (look.calm ? 150 : 190); const g = Math.min(158, (foot(d) + 60 - y0) / Math.max(1, s.rows.length - 0.4))
    s.rows.forEach(([l, v], i) => { const q = at(t, 0.35 + i * 0.1); const y = y0 + i * g; x.globalAlpha = q; const lw = width(x, l, 46, 440, -0.015); T(x, l, M, y + 10, { size: 46, w: 440, c: p.dim }); T(x, v, SW - M, y + 14, { size: fit(x, v, SW - 2 * M - lw - 40, 98), al: 'r', c: p.fg }); x.fillStyle = p.fg; x.globalAlpha = q * 0.2; if (i < s.rows.length - 1) x.fillRect(M, y + g * 0.36, SW - 2 * M, 2); x.globalAlpha = 1 })
    if (s.name) { x.globalAlpha = at(t, 1); T(x, s.name, SW - M, H - 118, { size: 44, al: 'r', w: 480, c: p.fg }); x.globalAlpha = 1 }
  },
}
/** Eigenes Zeichen je Trainingstyp */
function emblem(x: C, H: number, t: number, p: Pal, n: string) {
  const q = at(t, 0.2, 1.6); const cy = H * 0.4; const R = 300; x.save(); x.fillStyle = p.ac; x.strokeStyle = p.ac
  if (n.includes('EARLY')) { x.beginPath(); x.rect(0, 0, SW, cy + 90); x.clip(); x.beginPath(); x.arc(SW / 2, cy + 90 + (1 - q) * 340 - 30, R, 0, 7); x.fill() }
  else if (n.includes('NIGHT')) { x.beginPath(); x.arc(SW / 2, cy, R * q, 0.75, 5.1); x.arc(SW / 2 + 130 * q, cy - 60 * q, R * 0.8 * q, 4.6, 1.15, true); x.fill() }
  else if (n.includes('HYBRID')) { rr(x, SW / 2 - 330 * q, cy - 250, 300 * q, 500, 34); x.fill(); x.globalAlpha = 0.75; x.fillStyle = p.fg; x.beginPath(); x.arc(SW / 2 + 90, cy, 250 * q, 0, 7); x.fill() }
  else if (n.includes('CONSISTENT')) for (let i = 0; i < 7; i++) { const z = at(t, 0.2 + i * 0.1); rr(x, M + 40 + i * 124, cy + 250 - 500 * z, 84, 500 * z, 50); x.fill() }
  else if (n.includes('POWER')) for (let i = 0; i < 4; i++) { const z = at(t, 0.2 + i * 0.16, 0.8); const w = 860 - i * 170; rr(x, SW / 2 - w / 2, cy + 190 - i * 142 - (1 - z) * 500, w, 124, 24); x.globalAlpha = z; x.fill() }
  else if (n.includes('EXPLORER')) motif(x, H * 1.12, t, p, 3, q)
  else for (let i = 0; i < 7; i++) { const z = at(t, 0.2 + i * 0.08); const h = (i > 4 ? 560 : 110) * z; x.globalAlpha = i > 4 ? 1 : 0.5; rr(x, M + 40 + i * 124, cy + 260 - h, 84, h, 50); x.fill() }
  x.restore()
}

/* ---------- Bild zusammensetzen ---------- */
export interface Deck { slides: Slide[]; look: Look; assets: Assets }
const palOf = (d: Deck, i: number) => { const s = d.slides[i]; const l = d.look; let k = (ORDER[s.id] ?? i) % l.pals.length; const prev = i > 0 ? (ORDER[d.slides[i - 1].id] ?? i - 1) % l.pals.length : -1; if (l.pals.length > 1 && k === prev) k = (k + 1) % l.pals.length; return l.pals[k] }
function drawSlide(x: C, H: number, d: Deck, i: number, t: number) {
  const p = palOf(d, i); const s = d.slides[i]; const g = ground(p, H, d.assets, d.look.calm); x.save(); x.beginPath(); x.rect(0, 0, SW, H); x.clip()
  // Fotos bewegen sich kaum merklich
  if (p.photo) { const z = 1.03 + Math.min(t, 12) * 0.006; x.drawImage(g, (SW - SW * z) / 2, (H - H * z) / 2, SW * z, H * z) } else x.drawImage(g, 0, 0)
  ;(DRAW[s.kind] as (a: D, b: Slide) => void)({ x, H, t, p, look: d.look }, s); if (s.kind !== 'intro' || d.look.calm) wordmark(x, M, H - 150, 34, p.fg); else wordmark(x, M, H - 150, 34, p.fg); x.restore()
}
export const SWAP = 0.6
/** Übergang: Die neue Seite schiebt sich im Muster des Jahres über die alte */
function mask(x: C, H: number, k: Look['concept'], calm: boolean, q: number) {
  x.beginPath(); if (calm) { x.rect(0, H * (1 - q), SW, H); return }
  if (k === 0) for (let i = 0; i < 7; i++) { const z = eo(q * 1.5 - i * 0.08); x.rect(i % 2 ? 0 : SW * (1 - z), (H / 7) * i, SW * z, H / 7 + 1) } else if (k === 1) x.arc(SW * 0.5, H * 0.6, q * H, 0, 7); else if (k === 2) { const a = SW * 1.7 * q; x.moveTo(-SW * 0.4, H); x.lineTo(-SW * 0.4 + a * 1.4, H); x.lineTo(a * 1.4, 0); x.lineTo(-SW * 0.4, 0) } else { x.moveTo(0, H); for (let i = 0; i <= 6; i++) x.lineTo((SW / 6) * i, H - (H + 260) * q + (i % 2 ? 0 : 200)); x.lineTo(SW, H) }
}
export function drawFrame(x: C, H: number, d: Deck, i: number, t: number, prev: number | null) {
  if (prev == null || t >= SWAP) return drawSlide(x, H, d, i, t)
  drawSlide(x, H, d, prev, 20); x.save(); mask(x, H, d.look.concept, d.look.calm, eo(t / SWAP)); x.clip(); drawSlide(x, H, d, i, t); x.restore()
}
/** Nach den Einblendungen steht das Bild auf Farbflächen still. Dann muss nichts neu gezeichnet werden. */
export const settled = (d: Deck, i: number, t: number) => t > 3.4 && !palOf(d, i).photo && !['intro', 'outro', 'type'].includes(d.slides[i].kind)
export const slideSec = (d: Deck, i: number) => (d.look.calm ? 4.8 : d.slides[i].kind === 'overview' ? 7 : d.slides[i].kind === 'intro' ? 4.4 : 5.6)
export async function slidePng(d: Deck, i: number): Promise<Blob> { const c = document.createElement('canvas'); c.width = SW; c.height = 1920; drawSlide(c.getContext('2d')!, 1920, d, i, 30); return new Promise((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('Das Bild konnte nicht erstellt werden.'))), 'image/png')) }

/* ---------- Karte zu einem einzelnen Training ---------- */
export interface CardData { name: string; date: string; photo: string; tint: string; stats: [string, string][]; records: string[] }
export function drawCard(x: C, H: number, a: Assets, c: CardData) {
  const p: Pal = { bg: c.tint, fg: '#efede4', ac: '#c9b27e', dim: '#d2d1c6', photo: c.photo }; x.drawImage(ground(p, H, a, false), 0, 0); wordmark(x, M, 190, 40, p.fg); T(x, c.date, SW - M, 226, { size: 42, w: 440, al: 'r', c: p.fg })
  const rec = c.records.length; const rows = Math.ceil(c.stats.length / 2); let y = H - 250 - (rec ? rec * 62 + 110 : 0) - rows * 190; const n = `${c.name}.`; const sz = fit(x, n, SW - 2 * M + 10, 300, 620, -0.06); T(x, n, M - sz * 0.045, y - 40, { size: sz, w: 620, tr: -0.06, c: p.fg })
  c.stats.forEach(([v, l], i) => { const px = M + (i % 2) * ((SW - 2 * M) / 2); const yy = y + 120 + Math.floor(i / 2) * 190; T(x, v, px, yy, { size: fit(x, v, (SW - 2 * M) / 2 - 30, 104), c: p.fg }); T(x, l, px, yy + 56, { size: 38, w: 440, c: p.dim }) }); y += rows * 190 + 90
  if (rec) { x.fillStyle = p.fg; x.globalAlpha = 0.3; x.fillRect(M, y - 24, SW - 2 * M, 2); x.globalAlpha = 1; T(x, rec === 1 ? 'Neuer Rekord' : 'Neue Rekorde', M, y + 44, { size: 38, w: 440, c: p.dim }); c.records.forEach((r, i) => T(x, r, M, y + 108 + i * 62, { size: fit(x, r, SW - 2 * M, 50, 520, -0.015), w: 520, tr: -0.015, c: p.fg })) }
}
