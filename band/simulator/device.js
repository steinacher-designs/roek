/* Das nachgestellte Armband: derselbe Kern wie auf dem F07, dazu künstliche Sensoren.
   Alle Messwerte sind Demodaten. Das meldet der Simulator auch über die Verbindung (demo: 1), damit RØK sie nie speichert. */
import { createGraphics, E, PALETTE } from './graphics.js'
import { FONTS, LOGO, makeCore, VERSION } from './core.gen.js'
const bytes = b => atob(b); const FILE = Object.fromEntries(Object.entries(FONTS).map(([k, v]) => [k, bytes(v)])); const RGB = PALETTE.map(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)))
export { VERSION, PALETTE }
/** @param {{ canvas?: HTMLCanvasElement | null, store?: Record<string, string>, onSave?: (s: Record<string, string>) => void, onText?: (s: string) => void, onVibrate?: (p: number[], strength: number) => void, onScreen?: (on: boolean, level: number) => void, quick?: boolean, timeKnown?: boolean }} o */
export function createBand(o) {
  const g = createGraphics(80, 160); const files = { ...(o.store ?? {}) }; const plans = [[], []]; const days = new Map(); const demo = { pulse: 68, mode: 'still', battery: 78, charging: false }; let speed = 1, base = Date.now(), real = Date.now(), known = !!o.timeKnown
  const now = () => base + (Date.now() - real) * speed; let canvas = o.canvas ?? null, lastAcc = now(), hrT = 0, ph = 0, alive = true, on = false
  const saved = () => o.onSave?.({ ...files })
  // Vergangene Tage als Demodaten: Nacht mit ruhigem Puls, tagsüber Schritte
  const seed = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x) }
  const past = (k, i) => { const h = i / 12; const r = seed(k, i); if (h < 6.3 + seed(k, 1) * 1.2 || h > 23.4 - seed(k, 2) * 1.1) return [0, r > 0.86 ? 7 : r > 0.5 ? 1 : 0, i % 2 ? 0 : Math.round(54 + seed(k, 3) * 5 + 4 * Math.abs(h - 4) / 4 + r * 4)]; const busy = h > 7.5 && h < 21 && r > 0.55; return [busy ? (h > 17 && h < 17.7 + seed(k, 4) ? 520 : Math.round(r * 170)) : 0, busy ? 45 : 12, i % 2 ? 0 : Math.round(66 + r * 22 + (busy ? 18 : 0))] }
  const H = {
    g, hw: 'SIM', demo: true, fast: true, logo: { width: LOGO.w, height: LOGO.h, buffer: Uint8Array.from(bytes(LOGO.b), c => c.charCodeAt(0)) }, now, rnd: Math.random, pal: l => l, conv: (a, b, s) => { let n = 0; for (let i = 0; i < a.length; i++) n += a[i] * b[i + s]; return n },
    timeOk: () => known, setTime: () => { known = true }, flip: () => paint(), lcd: (b, n) => { on = b; o.onScreen?.(b, b ? [0, 0.45, 0.65, 0.84, 0.93, 1][n] : 0); if (!b) blank() },
    file: (n, a, l) => FILE[n].slice(a, a + l), load: n => files[n], save: (n, v) => { if (v === null) delete files[n]; else files[n] = v; saved() },
    planNew: f => { plans[f] = [] }, planSet: (f, i, s) => { plans[f][i] = s }, plan: (f, i) => plans[f][i] ?? null,
    rec: (k, i, r) => days.set(k * 288 + i, r), get: (k, i) => { const x = days.get(k * 288 + i); if (x) return x; const t = Math.floor((now() / 1000 - new Date(now()).getTimezoneOffset() * 60) / 300); return k * 288 + i < t && k * 288 + i > t - 22 * 288 ? past(k, i) : null }, hrNew: () => { delete files.hr }, hrAdd: (o, s) => { files.hr = (files.hr ?? '').slice(0, o) + s; saved() }, hrGet: () => files.hr ?? '',
    batt: () => ({ p: demo.battery, c: demo.charging }),
    acc: () => { const t = now(); const n = Math.min(32, Math.floor((t - lastAcc) / 64)); const out = []; for (let i = 0; i < n; i++) { const s = (lastAcc + i * 64) / 1000; const a = demo.mode === 'walk' ? Math.sin(s * Math.PI * 3.7) * 9 : demo.mode === 'lift' ? Math.sin(s * Math.PI * 0.7) * 5 + (Math.random() - 0.5) * 4 : 0; out.push([Math.round(a * 0.4), Math.round((Math.random() - 0.5) * 0.8), Math.round(32 + a)]) } lastAcc += n * 64; if (t - lastAcc > 4000) lastAcc = t; return out },
    hr: (b, f) => { clearInterval(hrT); if (b) hrT = setInterval(() => { for (let k = 0; k < speed; k++) { ph += demo.pulse / 60 / 25 * Math.PI * 2; f(0.5 + 0.004 * Math.sin(ph) + 0.0015 * Math.sin(2 * ph + 1) + (Math.random() - 0.5) * 0.0008) } }, 40) },
    vib: (p, s) => o.onVibrate?.(p, s), send: s => o.onText?.(s), update: m => { if (m.o === 0) H.neu = ''; H.neu += atob(m.b); if (!m.c) return 1; return H.neu.length === m.z && core.RBC(H.neu) === m.c ? 2 : 0 }, reboot: () => o.onReboot?.(), bench: () => {},
  }
  const img = typeof ImageData === 'undefined' ? null : new ImageData(80, 160)
  const paint = () => { if (!canvas || !img || !on) return; const d = img.data; for (let i = 0; i < 12800; i++) { const c = RGB[g.px[i]]; d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = 255 } canvas.getContext('2d').putImageData(img, 0, 0) }
  const blank = () => { const c = canvas?.getContext('2d'); if (c) { c.fillStyle = '#000'; c.fillRect(0, 0, 80, 160) } }
  // Eigener Taktgeber auf der Uhr des Armbands: So stimmen Pausen auch, wenn die Zeit schneller läuft
  let list = [], ids = 1; const sT = (f, ms) => { list.push({ id: ids, at: now() + Math.max(1, ms), f }); return ids++ }; const sI = (f, ms) => { list.push({ id: ids, at: now() + ms, f, every: ms }); return ids++ }; const clear = id => { list = list.filter(x => x.id !== id) }
  const tick = () => { for (let n = 0; n < 400; n++) { const t = now(); const x = list.filter(y => y.at <= t).sort((p, q) => p.at - q.at)[0]; if (!x) return; if (x.every) x.at = Math.max(x.at + x.every, t - 5000); else clear(x.id); x.f() } }
  const clock = setInterval(tick, 20)
  const core = makeCore(H, E, sT, sI, clear, clear); core.app.start(!!o.quick)
  return {
    demo, app: core.app, analyse: core.RBA, graphics: g, show: c => { canvas = c; if (on) paint(); else blank() }, press: () => alive && core.app.key(true), release: () => alive && core.app.key(false),
    /** Schneller laufende Uhr, um Pausen und Nächte nicht abwarten zu müssen */
    speed: n => { base = now(); real = Date.now(); speed = n }, now,
    connect: () => core.app.link(true), disconnect: () => core.app.link(false), rx: s => alive && core.app.rx(s), stop: () => { alive = false; clearInterval(hrT); clearInterval(clock); list = [] },
  }
}
