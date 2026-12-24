export interface Pt { x: number; y: number }
export type Quad = [Pt, Pt, Pt, Pt] // oben links, oben rechts, unten rechts, unten links
export interface Gray { d: Uint8ClampedArray; w: number; h: number }

export async function loadImage(f: Blob, max = 2200): Promise<ImageData> {
  const b = await createImageBitmap(f, { imageOrientation: 'from-image' }); const k = Math.min(1, max / Math.max(b.width, b.height)); const w = Math.round(b.width * k); const h = Math.round(b.height * k)
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true })!; g.imageSmoothingQuality = 'high'; g.drawImage(b, 0, 0, w, h); b.close(); return g.getImageData(0, 0, w, h)
}
export function gray(i: { data: Uint8ClampedArray; width: number; height: number }): Gray { const d = new Uint8ClampedArray(i.width * i.height); for (let p = 0, q = 0; p < d.length; p++, q += 4) d[p] = (i.data[q] * 77 + i.data[q + 1] * 150 + i.data[q + 2] * 29) >> 8; return { d, w: i.width, h: i.height } }
function shrink(g: Gray, max: number): Gray { const k = Math.max(1, Math.ceil(Math.max(g.w, g.h) / max)); const w = Math.floor(g.w / k); const h = Math.floor(g.h / k); const d = new Uint8ClampedArray(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) s += g.d[(y * k + j) * g.w + x * k + i]; d[y * w + x] = s / (k * k) } return { d, w, h } }
export function otsu(g: Gray): number { const h = new Float64Array(256); g.d.forEach(v => h[v]++); const n = g.d.length; let sum = 0; for (let i = 0; i < 256; i++) sum += i * h[i]; let wb = 0; let sb = 0; let best = -1; let t = 127; for (let i = 0; i < 256; i++) { wb += h[i]; if (!wb) continue; const wf = n - wb; if (!wf) break; sb += i * h[i]; const m = sb / wb - (sum - sb) / wf; const v = wb * wf * m * m; if (v > best) { best = v; t = i } } return t }
/** Seitenränder finden: größte zusammenhängende helle Fläche, deren äußerste Ecken. Ohne klaren Rand gilt das ganze Bild. */
export function findPage(img: { data: Uint8ClampedArray; width: number; height: number }): { quad: Quad; found: boolean } {
  const W = img.width; const H = img.height; const full: Quad = [{ x: 0, y: 0 }, { x: W, y: 0 }, { x: W, y: H }, { x: 0, y: H }]
  const g = shrink(gray(img), 260); const { w, h } = g; const t = otsu(g); let bin = new Uint8Array(w * h); for (let i = 0; i < bin.length; i++) bin[i] = g.d[i] > t ? 1 : 0
  // Schrift und Linien schließen, damit die Seite eine Fläche bleibt
  const morph = (src: Uint8Array, r: number, on: 0 | 1) => { const o = new Uint8Array(src); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (src[y * w + x] === on) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const X = x + i; const Y = y + j; if (X >= 0 && Y >= 0 && X < w && Y < h) o[Y * w + X] = on } return o }
  bin = morph(morph(bin, 3, 1), 3, 0)
  const lab = new Int32Array(w * h); let best: number[] = []; let id = 0
  for (let s = 0; s < bin.length; s++) { if (!bin[s] || lab[s]) continue; id++; const q = [s]; lab[s] = id; for (let k = 0; k < q.length; k++) { const p = q[k]; const x = p % w; for (const n of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (n >= 0 && n < bin.length && bin[n] && !lab[n]) { lab[n] = id; q.push(n) } } if (q.length > best.length) best = q }
  const share = best.length / bin.length; if (share < 0.18 || share > 0.96) return { quad: full, found: false }
  const ex = (f: (x: number, y: number) => number) => { let v = -Infinity; let r: Pt = { x: 0, y: 0 }; for (const p of best) { const x = p % w; const y = Math.floor(p / w); const s = f(x, y); if (s > v) { v = s; r = { x: ((x + 0.5) / w) * W, y: ((y + 0.5) / h) * H } } } return r }
  const quad: Quad = [ex((x, y) => -x - y), ex((x, y) => x - y), ex((x, y) => x + y), ex((x, y) => y - x)]
  const area = Math.abs(quad.reduce((a, p, i) => { const n = quad[(i + 1) % 4]; return a + p.x * n.y - n.x * p.y }, 0) / 2) / (W * H)
  // Die Fläche muss das Viereck weitgehend füllen, sonst ist es keine Seite
  return area > 0.18 && share / area > 0.82 ? { quad, found: true } : { quad: full, found: false }
}
/** Projektive Abbildung vom Rechteck w × h auf das Viereck */
export function homography(w: number, h: number, q: Quad): number[] {
  const s = [[0, 0], [w, 0], [w, h], [0, h]]; const A: number[][] = []
  s.forEach(([x, y], i) => { A.push([x, y, 1, 0, 0, 0, -q[i].x * x, -q[i].x * y, q[i].x], [0, 0, 0, x, y, 1, -q[i].y * x, -q[i].y * y, q[i].y]) })
  for (let c = 0; c < 8; c++) { let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r; [A[c], A[p]] = [A[p], A[c]]; const v = A[c][c]; if (Math.abs(v) < 1e-12) throw new Error('Die Ecken liegen auf einer Linie.'); for (let k = c; k < 9; k++) A[c][k] /= v; for (let r = 0; r < 8; r++) if (r !== c) { const f = A[r][c]; if (f) for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k] } }
  return A.map(r => r[8])
}
export function warp(img: { data: Uint8ClampedArray; width: number; height: number }, q: Quad, max = 1900): Gray {
  const D = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y); let w = Math.max(D(q[0], q[1]), D(q[3], q[2])); let h = Math.max(D(q[0], q[3]), D(q[1], q[2])); const k = Math.min(1, max / Math.max(w, h)); w = Math.max(8, Math.round(w * k)); h = Math.max(8, Math.round(h * k))
  const g = gray(img); const m = homography(w, h, q); const d = new Uint8ClampedArray(w * h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const z = m[6] * x + m[7] * y + 1; const u = Math.min(g.w - 1.001, Math.max(0, (m[0] * x + m[1] * y + m[2]) / z)); const v = Math.min(g.h - 1.001, Math.max(0, (m[3] * x + m[4] * y + m[5]) / z)); const X = u | 0; const Y = v | 0; const a = u - X; const b = v - Y; const p = Y * g.w + X; d[y * w + x] = (g.d[p] * (1 - a) + g.d[p + 1] * a) * (1 - b) + (g.d[p + g.w] * (1 - a) + g.d[p + g.w + 1] * a) * b }
  return { d, w, h }
}
/** Schatten ausgleichen und Kontrast anheben: Helligkeit im Verhältnis zur Umgebung */
export function enhance(g: Gray): Gray {
  const { w, h } = g; const I = new Float64Array((w + 1) * (h + 1)); for (let y = 0; y < h; y++) { let r = 0; for (let x = 0; x < w; x++) { r += g.d[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + r } }
  const R = Math.max(12, Math.round(Math.min(w, h) / 22)); const d = new Uint8ClampedArray(w * h)
  for (let y = 0; y < h; y++) { const y0 = Math.max(0, y - R); const y1 = Math.min(h, y + R + 1); for (let x = 0; x < w; x++) { const x0 = Math.max(0, x - R); const x1 = Math.min(w, x + R + 1); const m = (I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0)); const r = g.d[y * w + x] / Math.max(1, m); d[y * w + x] = Math.max(0, Math.min(255, ((r - 0.55) / 0.41) * 255)) } }
  return { d, w, h }
}
export function toCanvas(g: Gray, x = 0, y = 0, w = g.w, h = g.h): HTMLCanvasElement { const c = document.createElement('canvas'); c.width = w; c.height = h; const i = new ImageData(w, h); for (let j = 0; j < h; j++) for (let k = 0; k < w; k++) { const v = g.d[(y + j) * g.w + x + k]; const p = (j * w + k) * 4; i.data[p] = i.data[p + 1] = i.data[p + 2] = v; i.data[p + 3] = 255 } c.getContext('2d')!.putImageData(i, 0, 0); return c }
export async function fromUrl(u: string): Promise<Gray> { return gray(await loadImage(await (await fetch(u)).blob())) }
/** Textzeilen über die waagerechte Schwärzungssumme trennen. Durchgehende Tabellenlinien werden vorher entfernt. */
export function findLines(g: Gray): { x: number; y: number; w: number; h: number }[] {
  const { w, h } = g; const ink = new Uint8Array(w * h); for (let i = 0; i < ink.length; i++) ink[i] = g.d[i] < 128 ? 1 : 0
  for (let y = 0; y < h; y++) { let run = 0; for (let x = 0; x <= w; x++) { if (x < w && ink[y * w + x]) run++; else { if (run > w * 0.16) for (let k = x - run; k < x; k++) ink[y * w + k] = 0; run = 0 } } }
  for (let x = 0; x < w; x++) { let run = 0; for (let y = 0; y <= h; y++) { if (y < h && ink[y * w + x]) run++; else { if (run > h * 0.09) for (let k = y - run; k < y; k++) ink[k * w + x] = 0; run = 0 } } }
  const row = new Float64Array(h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) row[y] += ink[y * w + x]; const s = row.map((_, y) => { let a = 0; let n = 0; for (let k = -2; k <= 2; k++) if (y + k >= 0 && y + k < h) { a += row[y + k]; n++ } return a / n })
  const thr = Math.max(1.5, w * 0.0035); const seg: [number, number][] = []; let st = -1; for (let y = 0; y <= h; y++) { if (y < h && s[y] > thr) { if (st < 0) st = y } else if (st >= 0) { seg.push([st, y]); st = -1 } }
  const big = seg.filter(([a, b]) => b - a >= h * 0.007); const hs = big.map(([a, b]) => b - a).sort((a, b) => a - b); const med = hs[Math.floor(hs.length / 2)] ?? 0; const out: { x: number; y: number; w: number; h: number }[] = []
  for (const [a, b] of big) { if (b - a < med * 0.35) continue; const parts = med ? Math.max(1, Math.round((b - a) / (med * 1.9))) : 1; for (let p = 0; p < parts; p++) { const y0 = Math.max(0, Math.floor(a + ((b - a) * p) / parts - med * 0.22)); const y1 = Math.min(h, Math.ceil(a + ((b - a) * (p + 1)) / parts + med * 0.22)); let x0 = w; let x1 = 0; for (let x = 0; x < w; x++) { let c = 0; for (let y = y0; y < y1; y++) c += ink[y * w + x]; if (c > 1) { x0 = Math.min(x0, x); x1 = Math.max(x1, x) } } if (x1 - x0 > w * 0.015) out.push({ x: Math.max(0, x0 - 8), y: y0, w: Math.min(w, x1 + 9) - Math.max(0, x0 - 8), h: y1 - y0 }) } }
  return out
}
