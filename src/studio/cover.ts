import type { Cover, CoverRow, Font, Layer, Pic } from './model'

/* Zeichnet Cover. Dieselbe Funktion füllt Vorschau, Editor, Export, Story und Poster. */
let root: string = import.meta.env.BASE_URL; /** Die Verwaltung liegt einen Ordner tiefer */ export const setRoot = (r: string) => { root = r }; const asset = (p: string) => root + p
export const CW = 1080; export const CH = 1350
const FAM: Record<Font, string> = { anton: '"Studio Anton"', serif: '"Studio Serif"', 'serif-i': '"Studio Serif Italic"', wide: '"Studio Wide"', shoulders: '"Studio Shoulders"', sans: '"DM Sans Variable"', mono: '"IBM Plex Mono"' }
export const FONTS: [Font, string][] = [['sans', 'Grotesk'], ['wide', 'Breit'], ['anton', 'Plakat'], ['shoulders', 'Industrie'], ['serif', 'Antiqua'], ['serif-i', 'Kursiv'], ['mono', 'Mono']]
const css = (f: Font, px: number) => `${f === 'sans' ? 600 : f === 'mono' ? 500 : 400} ${px}px ${FAM[f]}, sans-serif`
let fonts: Promise<unknown> | null = null
/** Schriften erst laden, wenn das erste Cover gebraucht wird */
export const loadFonts = () => (fonts ??= Promise.all([...([['Studio Anton', 'anton'], ['Studio Serif', 'serif'], ['Studio Serif Italic', 'serif-i'], ['Studio Wide', 'wide'], ['Studio Shoulders', 'shoulders']] as const).map(async ([n, f]) => { try { const x = new FontFace(n, `url(${new URL(asset(`studio/${f}.woff2`), document.baseURI).href})`); await x.load(); document.fonts.add(x) } catch { /* Ersatzschrift */ } }), document.fonts.load(css('sans', 40)).catch(() => {}), document.fonts.load(css('mono', 40)).catch(() => {})]))
const imgs = new Map<string, Promise<HTMLImageElement | null>>()
/** Große eigene Bilder nicht dauerhaft im Speicher halten */
export function loadImg(src: string): Promise<HTMLImageElement | null> { let p = imgs.get(src); if (!p) { p = new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { imgs.delete(src); ok(null) }; i.src = src.startsWith('data:') || src.startsWith('blob:') ? src : asset(src) }); imgs.set(src, p); if (imgs.size > 24) imgs.delete(imgs.keys().next().value!) } return p }

let noise: HTMLCanvasElement | null = null
function grain(x: CanvasRenderingContext2D, w: number, h: number, a: number) {
  if (!noise) { noise = document.createElement('canvas'); noise.width = noise.height = 256; const c = noise.getContext('2d')!; const d = c.createImageData(256, 256); let s = 9; for (let i = 0; i < d.data.length; i += 4) { s = (s * 16807) % 2147483647; const v = (s / 2147483647) * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255 } c.putImageData(d, 0, 0) }
  const p = x.createPattern(noise, 'repeat')!; x.save(); x.globalCompositeOperation = 'overlay'; x.globalAlpha = a * 0.42; x.fillStyle = p; const k = Math.max(0.5, w / 720); x.scale(k, k); x.fillRect(0, 0, w / k, h / k); x.restore()
}
/** Bildausschnitt: gefüllte Fläche, x und y verschieben in Anteilen der Breite */
function photo(x: CanvasRenderingContext2D, i: HTMLImageElement, p: Pic, w: number, h: number) {
  const s = Math.max(w / i.naturalWidth, h / i.naturalHeight) * p.zoom; const iw = i.naturalWidth * s; const ih = i.naturalHeight * s; const px = Math.min(0, Math.max(w - iw, (w - iw) / 2 + p.x * w)); const py = Math.min(0, Math.max(h - ih, (h - ih) / 2 + p.y * w))
  // Safari kennt keine Filter auf der Zeichenfläche. Dort rechnet ein kleiner Ersatz über die Bildpunkte.
  const f = `${p.bw ? 'grayscale(1) ' : ''}brightness(${p.bright}) contrast(${p.contrast})${p.blur ? ` blur(${(p.blur * w) / 1080}px)` : ''}`
  if ((x as { filter?: string }).filter !== undefined) { x.save(); x.filter = f; x.drawImage(i, px, py, iw, ih); x.restore(); return }
  const k = p.blur ? Math.max(0.03, 1 / (1 + p.blur * 0.5)) : Math.min(1, 1080 / w); const c = document.createElement('canvas'); c.width = Math.max(8, Math.round(w * k)); c.height = Math.max(8, Math.round(h * k)); const y = c.getContext('2d', { willReadFrequently: true })!; y.imageSmoothingQuality = 'high'; y.drawImage(i, px * k, py * k, iw * k, ih * k)
  const d = y.getImageData(0, 0, c.width, c.height); const a = d.data; for (let n = 0; n < a.length; n += 4) { let r = a[n]; let g = a[n + 1]; let b = a[n + 2]; if (p.bw) r = g = b = 0.2126 * r + 0.7152 * g + 0.0722 * b; a[n] = (r * p.bright - 128) * p.contrast + 128; a[n + 1] = (g * p.bright - 128) * p.contrast + 128; a[n + 2] = (b * p.bright - 128) * p.contrast + 128 } y.putImageData(d, 0, 0); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, w, h)
}
/** Zeilen umbrechen und messen. Ohne Buchstabenabstand der Zeichenfläche wird jedes Zeichen einzeln gesetzt. */
export interface Box { x: number; y: number; w: number; h: number; px: number; lines: string[] }
const width = (x: CanvasRenderingContext2D, t: string, ls: number) => [...t].length ? x.measureText(t).width + ls * ([...t].length - 1) : 0
export function measure(x: CanvasRenderingContext2D, l: Layer, W: number, H: number): Box {
  if (l.k !== 'text') { const h = l.k === 'line' ? Math.max(2, W * 0.004) : l.k === 'ring' ? l.w * W : (l.h ?? 0.1) * H; return { x: l.x * W, y: l.y * H, w: l.w * W, h, px: 0, lines: [] } }
  const raw = (l.upper ? (l.text ?? '').toLocaleUpperCase('de') : l.text ?? '').split('\n'); let px = (l.size ?? 0.05) * W; const max = l.w * W
  if (l.fit) { x.font = css(l.font ?? 'sans', 100); const m = Math.max(1, ...raw.map(t => width(x, t, (l.ls ?? 0) * 100))); px = Math.min(W * 1.2, (max / m) * 100) }
  x.font = css(l.font ?? 'sans', px); const ls = (l.ls ?? 0) * px; const lines: string[] = []
  for (const t of raw) { if (l.fit) { lines.push(t); continue } let cur = ''; for (const wd of t.split(' ')) { const n = cur ? `${cur} ${wd}` : wd; if (cur && width(x, n, ls) > max) { lines.push(cur); cur = wd } else cur = n } lines.push(cur) }
  const w = Math.max(...lines.map(t => width(x, t, ls)), 1); const h = lines.length * px * (l.lh ?? 1); const ax = l.x * W; return { x: l.align === 'right' ? ax - w : l.align === 'center' ? ax - w / 2 : ax, y: l.y * H, w, h, px, lines }
}
function layer(x: CanvasRenderingContext2D, l: Layer, W: number, H: number) {
  const b = measure(x, l, W, H); x.save(); x.globalAlpha = l.a ?? 1; x.globalCompositeOperation = l.blend && l.blend !== 'normal' ? l.blend : 'source-over'; if (l.rot) { x.translate(b.x + b.w / 2, b.y + b.h / 2); x.rotate((l.rot * Math.PI) / 180); x.translate(-b.x - b.w / 2, -b.y - b.h / 2) }
  x.fillStyle = l.color; x.strokeStyle = l.color
  if (l.k === 'box' || l.k === 'line') x.fillRect(b.x, b.y, b.w, b.h); else if (l.k === 'ring') { x.lineWidth = W * 0.012; x.beginPath(); x.arc(b.x + b.w / 2, b.y + b.h / 2, Math.max(1, b.w / 2 - x.lineWidth), 0, 7); x.stroke() }
  else {
    x.font = css(l.font ?? 'sans', b.px); x.textBaseline = 'alphabetic'; x.textAlign = 'left'; const ls = (l.ls ?? 0) * b.px; const lh = b.px * (l.lh ?? 1); const m = x.measureText('H'); const cap = m.actualBoundingBoxAscent || b.px * 0.7; x.lineWidth = Math.max(1, b.px * 0.012)
    b.lines.forEach((t, i) => { const w = width(x, t, ls); let px = l.align === 'right' ? l.x * W - w : l.align === 'center' ? l.x * W - w / 2 : l.x * W; const py = b.y + i * lh + (lh - cap) / 2 + cap
      // Chrom: Himmel, Horizontkante, Bodenreflexion
      if (l.metal) { const g = x.createLinearGradient(0, py - cap, 0, py); ([[0, '#fbfcfd'], [0.18, '#b9c0c6'], [0.44, '#8d969d'], [0.5, '#23282c'], [0.53, '#f4f6f7'], [0.72, '#c5cbd0'], [1, '#4b5258']] as const).forEach(([o, c]) => g.addColorStop(o, c)); x.fillStyle = g }
      const put = (s: string, at: number) => (l.outline ? x.strokeText(s, at, py) : x.fillText(s, at, py)); if (!ls) put(t, px); else for (const c of t) { put(c, px); px += x.measureText(c).width + ls } })
  } x.restore()
}
export async function paint(cv: HTMLCanvasElement, c: Cover, o: { only?: 'back' | 'front' } = {}) {
  await loadFonts(); const i = c.pic ? await loadImg(c.pic.src) : null; const W = cv.width; const H = cv.height; const x = cv.getContext('2d')!; draw(x, W, H, c, i, o); return cv
}
/** Fläche beliebigen Formats. Texte bleiben im Verhältnis 4:5, bei Stories füllt der Hintergrund den Rest. */
export function draw(x: CanvasRenderingContext2D, W: number, H: number, c: Cover, i: HTMLImageElement | null, o: { only?: 'back' | 'front' } = {}) {
  x.save(); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; if (o.only !== 'front') ground(x, W, H, c, i)
  if (o.only !== 'back') { const h = Math.min(H, (W * CH) / CW); x.translate(0, (H - h) / 2); c.layers.forEach(l => layer(x, l, W, h)); x.translate(0, -(H - h) / 2); if (c.grain) grain(x, W, H, c.grain) } x.restore()
}
function ground(x: CanvasRenderingContext2D, W: number, H: number, c: Cover, i: HTMLImageElement | null) {
  x.fillStyle = c.bg; x.fillRect(0, 0, W, H); if (c.pic && i) photo(x, i, c.pic, W, H)
  if (c.tint) { x.globalAlpha = c.tint.a; x.globalCompositeOperation = c.tint.mode === 'normal' ? 'source-over' : c.tint.mode; x.fillStyle = c.tint.c; x.fillRect(0, 0, W, H); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over' }
  if (c.flash) { const g = x.createRadialGradient(W * 0.56, H * 0.46, W * 0.08, W * 0.56, H * 0.46, H * 0.72); g.addColorStop(0, 'rgba(240,246,255,.34)'); g.addColorStop(0.35, 'rgba(160,185,255,.08)'); g.addColorStop(1, 'rgba(0,0,10,.78)'); x.fillStyle = g; x.fillRect(0, 0, W, H) }
  if (c.shade) { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, `rgba(0,0,0,${c.shade * 0.7})`); g.addColorStop(0.35, 'rgba(0,0,0,0)'); g.addColorStop(0.6, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${c.shade})`); x.fillStyle = g; x.fillRect(0, 0, W, H) }
}
const blobOf = (cv: HTMLCanvasElement, type: string, q?: number) => new Promise<Blob>((ok, no) => cv.toBlob(b => (b ? ok(b) : no(new Error('Das Bild ist zu groß für diesen Browser.'))), type, q))
export async function render(c: Cover, w: number, h = Math.round((w * CH) / CW), type = 'image/png', q?: number) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; await paint(cv, c); const b = await blobOf(cv, type, q); cv.width = 0; return b }

/* ---------- Vorschaubilder ---------- */
const thumbs = new Map<string, string>(); const wait = new Map<string, Promise<string>>()
let chain: Promise<unknown> = Promise.resolve()
/** Eins nach dem anderen und im Zwischenspeicher, damit Scrollen flüssig bleibt */
export function thumb(key: string, c: Cover, w: number): Promise<string> {
  const k = `${key}@${w}`; const t = thumbs.get(k); if (t) return Promise.resolve(t); const p = wait.get(k); if (p) return p
  const n = (chain = chain.then(async () => { const u = URL.createObjectURL(await render(c, w, undefined, 'image/webp', 0.86)); thumbs.set(k, u); wait.delete(k); if (thumbs.size > 120) { const [o, v] = thumbs.entries().next().value!; URL.revokeObjectURL(v); thumbs.delete(o) } await new Promise(r => setTimeout(r)); return u }).catch(() => '')) as Promise<string>; wait.set(k, n); return n
}
export const thumbNow = (key: string, w: number) => thumbs.get(`${key}@${w}`)
export const dropThumbs = (key: string) => { for (const [k, u] of thumbs) if (k.startsWith(`${key}:`) || k.startsWith(`${key}@`)) { URL.revokeObjectURL(u); thumbs.delete(k) } }
export const rowKey = (r: CoverRow) => `${r.id}:${r.updatedAt ?? 0}`

/* ---------- Farben ---------- */
const hex = (r: number, g: number, b: number) => `#${[r, g, b].map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`
/** Fünf prägende Farben eines Bildes: grob zählen, dann möglichst verschiedene behalten */
export function palette(i: CanvasImageSource, n = 5): string[] {
  const c = document.createElement('canvas'); c.width = c.height = 48; const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(i, 0, 0, 48, 48); const d = x.getImageData(0, 0, 48, 48).data; const m = new Map<number, [number, number, number, number]>()
  for (let k = 0; k < d.length; k += 4) { const q = ((d[k] >> 5) << 6) | ((d[k + 1] >> 5) << 3) | (d[k + 2] >> 5); const o = m.get(q) ?? [0, 0, 0, 0]; o[0] += d[k]; o[1] += d[k + 1]; o[2] += d[k + 2]; o[3]++; m.set(q, o) }
  const l = [...m.values()].map(o => { const [r, g, b] = [o[0] / o[3], o[1] / o[3], o[2] / o[3]]; const s = Math.max(r, g, b) - Math.min(r, g, b); return { r, g, b, s: Math.sqrt(o[3]) * (1 + s / 90) } }).sort((a, b) => b.s - a.s); const out: typeof l = []
  for (const gap of [90, 55, 25, 0]) for (const a of l) { if (out.length >= n) break; if (!out.includes(a) && out.every(b => Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b) > gap)) out.push(a) } return out.map(a => hex(a.r, a.g, a.b))
}
/** Dunkler, gedämpfter Ton für den Hintergrund einer Detailseite */
export function deep(c: string): string { const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); const m = (r + g + b) / 3; const l = 0.2126 * r + 0.7152 * g + 0.0722 * b; const k = Math.min(1, 62 / Math.max(1, l)); return hex((m + (r - m) * 0.9) * k, (m + (g - m) * 0.9) * k, (m + (b - m) * 0.9) * k) }
export const groundOf = (c: Cover | null | undefined, fallback: string) => deep(c?.tint && c.tint.mode !== 'screen' && c.pic ? c.tint.c : c && !c.pic ? c.bg : fallback)
/** Eigene Aufnahme verkleinern. Durch das Neuzeichnen entfallen Ort und Kameradaten. */
export async function ownPhoto(f: Blob): Promise<string> { const { openPhoto } = await import('../lib/avatar'); const s = await openPhoto(f); const k = Math.min(1, 1400 / Math.max(s.width, s.height)); const c = document.createElement('canvas'); c.width = Math.round(s.width * k); c.height = Math.round(s.height * k); c.getContext('2d')!.drawImage(s, 0, 0, c.width, c.height); for (const q of [0.82, 0.7, 0.58, 0.45]) { const u = c.toDataURL('image/jpeg', q); if (u.length < 42e4 || q === 0.45) return u } return '' }

/* ---------- Vorlagen ---------- */
/** Untertitel kurz halten, ohne mitten im Wort zu enden */
export const brief = (t: string, n = 40) => { const s = t.trim(); return s.length <= n ? s : s.slice(0, n + 1).replace(/\s+\S*$/, '').replace(/[\s,;:–-]+$/, '') }
let n = 0; const id = () => `n${Date.now().toString(36)}${n++}`
const T = (text: string, font: Font, x: number, y: number, w: number, color: string, o: Partial<Layer> = {}): Layer => ({ id: id(), k: 'text', text, font, x, y, w, color, size: 0.05, ls: 0, lh: 1, align: 'left', ...o }); const S = (k: Layer['k'], x: number, y: number, w: number, color: string, h?: number, o: Partial<Layer> = {}): Layer => ({ id: id(), k, x, y, w, color, ...(h ? { h } : {}), ...o })
const P = (src: string, o: Partial<Pic> = {}): Pic => ({ src: `studio/${src}.webp`, x: 0, y: 0, zoom: 1, bright: 1, contrast: 1, bw: true, blur: 0, ...o })
/** Titel auf ein bis drei Zeilen verteilen */
const br = (t: string, max = 3) => { const w = t.trim().split(/\s+/); if (w.length < 2) return t.trim(); if (w.length === 2 || w.length > max) { const k = Math.ceil(w.length / 2); return `${w.slice(0, k).join(' ')}\n${w.slice(k).join(' ')}` } return w.join('\n') }
export const STYLES: { id: string; name: string; make: (title: string, sub: string) => Cover }[] = [
  { id: 'editorial', name: 'Editorial', make: (t, s) => ({ v: 1, bg: '#191b18', pic: P('laces', { contrast: 1.1 }), tint: null, shade: 0.55, grain: 0.4, layers: [T(br(t), 'serif', 0.05, 0.045, 0.9, '#f1efe6', { size: 0.16, ls: -0.03, lh: 0.9 }), T(s, 'sans', 0.05, 0.93, 0.7, '#f1efe6', { size: 0.032 })] }) },
  { id: 'swiss', name: 'Swiss Typography', make: (t, s) => ({ v: 1, bg: '#d8412b', grain: 0.15, layers: [T(br(t), 'sans', 0.05, 0.05, 0.9, '#f7f3ea', { size: 0.15, ls: -0.055, lh: 0.92 }), S('line', 0.05, 0.84, 0.9, '#f7f3ea'), T(s, 'sans', 0.05, 0.86, 0.6, '#f7f3ea', { size: 0.036, lh: 1.2, ls: -0.01 })] }) },
  { id: 'analog', name: 'Analog', make: (t, s) => ({ v: 1, bg: '#c7a878', pic: P('push', { contrast: 1.1 }), tint: { c: '#d0ad78', a: 0.85, mode: 'multiply' }, grain: 0.95, layers: [T(t, 'serif-i', 0.05, 0.05, 0.9, '#f6ead2', { size: 0.15, lh: 0.95, ls: -0.02 }), T(s, 'mono', 0.95, 0.935, 0.7, '#ff9a3d', { size: 0.036, align: 'right' })] }) },
  { id: 'industrial', name: 'Industrial', make: (t, s) => ({ v: 1, bg: '#0b0c0d', pic: P('rack', { contrast: 1.45, bright: 0.75 }), shade: 0.5, grain: 0.45, layers: [T(br(t), 'shoulders', 0.04, 0.3, 0.92, '#e6e8ea', { fit: true, lh: 0.78, metal: true, upper: true }), T(s, 'mono', 0.05, 0.94, 0.9, '#aeb4b9', { size: 0.03 })] }) },
  { id: 'brutalist', name: 'Brutalist', make: (t, s) => ({ v: 1, bg: '#cfcdc4', grain: 0.2, layers: [S('box', 0, 0.74, 1, '#121310', 0.26), T(br(t, 1), 'anton', 0.03, 0.03, 0.94, '#121310', { fit: true, lh: 1.02, upper: true, ls: -0.01 }), T(s, 'wide', 0.05, 0.93, 0.9, '#cfcdc4', { size: 0.036 })] }) },
  { id: 'minimal', name: 'Minimal', make: (t, s) => ({ v: 1, bg: '#ebe7dc', grain: 0.12, layers: [T(t, 'sans', 0.06, 0.78, 0.88, '#1b1d19', { size: 0.085, ls: -0.045, lh: 1 }), T(s, 'sans', 0.06, 0.93, 0.8, '#6d6a5e', { size: 0.032 })] }) },
  { id: 'vintage', name: 'Vintage Sports', make: (t, s) => ({ v: 1, bg: '#e4d3a4', pic: P('hex', { y: 0.16, zoom: 1.3 }), tint: { c: '#d9b679', a: 0.9, mode: 'multiply' }, grain: 0.8, layers: [S('box', 0, 0, 1, '#e9d9ae', 0.33), T(br(t, 1), 'anton', 0.045, 0.022, 0.91, '#a8371f', { size: 0.155, lh: 1.05, upper: true }), T(s, 'serif-i', 0.955, 0.265, 0.8, '#1f1a12', { size: 0.055, align: 'right' })] }) },
  { id: 'cinematic', name: 'Cinematic', make: (t, s) => ({ v: 1, bg: '#0a0f13', pic: P('room', { bright: 0.62, contrast: 1.2 }), tint: { c: '#24506a', a: 0.6, mode: 'color' }, shade: 0.6, grain: 0.55, layers: [S('box', 0, 0, 1, '#000000', 0.085), S('box', 0, 0.915, 1, '#000000', 0.085), T(t, 'serif', 0.5, 0.42, 0.86, '#f0e9d8', { size: 0.15, align: 'center', lh: 1 }), T(s, 'sans', 0.5, 0.86, 0.8, '#cfc8b8', { size: 0.028, align: 'center' })] }) },
  { id: 'mono', name: 'Monochrome', make: (t, s) => ({ v: 1, bg: '#2b2d2a', pic: P('chin', { contrast: 1.5 }), grain: 0.5, layers: [T(br(t, 1), 'wide', 0.045, 0.045, 0.91, '#0f100e', { fit: true, lh: 0.95, upper: true }), T(s, 'sans', 0.05, 0.93, 0.8, '#efeee8', { size: 0.032 })] }) },
  { id: 'magazine', name: 'Magazine', make: (t, s) => ({ v: 1, bg: '#b9b2a2', pic: P('curl', { contrast: 1.1, y: 0.05 }), tint: { c: '#cdbfa4', a: 0.6, mode: 'multiply' }, grain: 0.4, layers: [T(t, 'serif', 0.03, 0.012, 0.94, '#f3ecdc', { fit: true, ls: -0.04, lh: 0.95 }), S('line', 0.05, 0.86, 0.9, '#f3ecdc'), T(s, 'sans', 0.05, 0.878, 0.6, '#f3ecdc', { size: 0.036, lh: 1.2 })] }) },
]
export const textLayer = (text: string, color = '#f1efe6') => T(text, 'sans', 0.08, 0.44, 0.84, color, { size: 0.1, ls: -0.03 }); export const shapeLayer = (k: 'box' | 'line' | 'ring', color = '#f1efe6') => S(k, 0.2, 0.4, k === 'ring' ? 0.4 : 0.6, color, k === 'box' ? 0.12 : undefined)
export const PHOTOS = ['row', 'rack', 'laces', 'push', 'curl', 'chin', 'hex', 'arms', 'surf', 'room'].map(p => `studio/${p}.webp`)
