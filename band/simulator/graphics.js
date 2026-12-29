/* Kleine Nachbildung der Espruino-Zeichenfläche: nur die Befehle, die der Kern verwendet.
   tests/parity.mjs vergleicht jedes Bild Punkt für Punkt mit dem echten Espruino. */
export function createGraphics(w, h) {
  const px = new Uint8Array(w * h); let c = 0
  const g = {
    w, h, px,
    setColor(v) { c = v; return g },
    setPixel(x, y) { if (x >= 0 && y >= 0 && x < w && y < h) px[y * w + x] = c; return g },
    getPixel: (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? px[y * w + x] : 0),
    fillRect(x0, y0, x1, y1) { [x0, y0, x1, y1] = [Math.max(0, Math.trunc(x0)), Math.max(0, Math.trunc(y0)), Math.min(w - 1, Math.trunc(x1)), Math.min(h - 1, Math.trunc(y1))]; for (let y = y0; y <= y1; y++) px.fill(c, y * w + x0, y * w + Math.max(x0, x1 + 1)); return g },
    drawImage(i, x0, y0) { const b = i.buffer; for (let y = 0, n = 0; y < i.height; y++) for (let x = 0; x < i.width; x++, n++) { const v = b[n >> 2] >> (6 - (n & 3) * 2) & 3; if (v !== i.transparent) { const X = x0 + x, Y = y0 + y; if (X >= 0 && Y >= 0 && X < w && Y < h) px[Y * w + X] = i.palette[v] } } return g },
  }
  return g
}
/** Die wenigen Hilfen aus Espruino, die der Kern erwartet */
export const E = { toArrayBuffer: s => Uint8Array.from(s, x => x.charCodeAt(0)), sum: s => { let n = 0; for (let i = 0; i < s.length; i++) n += typeof s === 'string' ? s.charCodeAt(i) : s[i]; return n } }
export const PALETTE = ['#000000', '#4c4c48', '#a2a29b', '#f2f1ea', '#24241f', '#54544f', '#8d8d85', '#31352a', '#757c66', '#b4bd9c', '#3a2f22', '#8a6f4f', '#d0a878', '#20211e', '#30322d', '#c4705c']
