/* Eigener instrumentaler Klang, vollständig berechnet. Keine Aufnahme, keine fremde Musik. */
const F = (m: number) => 440 * 2 ** ((m - 69) / 12)
const MODES = [[0, 3, 7, 10, 14], [0, 4, 7, 11, 14], [0, 5, 7, 10, 15], [0, 3, 7, 12, 15]]
const PROG = [[0, -4, 3, -2], [0, 5, -4, -2], [0, -2, -5, 3], [0, 3, -4, 5]]
/** Plant das ganze Stück auf einmal. Gibt eine Funktion zum Ausblenden zurück. */
export function playScore(a: BaseAudioContext, out: AudioNode, secs: number, seed: number, calm: boolean, at = a.currentTime): () => void {
  const main = a.createGain(); main.gain.setValueAtTime(0, at); main.gain.linearRampToValueAtTime(0.72, at + 1.6); main.gain.setValueAtTime(0.72, at + Math.max(2, secs - 2.4)); main.gain.linearRampToValueAtTime(0, at + secs)
  const comp = a.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 3; main.connect(comp).connect(out)
  // Kurzes, weiches Echo für Raum
  const dl = a.createDelay(1); dl.delayTime.value = 0.375; const fb = a.createGain(); fb.gain.value = 0.34; const lp = a.createBiquadFilter(); lp.frequency.value = 1900; dl.connect(lp).connect(fb).connect(dl); const wet = a.createGain(); wet.gain.value = 0.32; dl.connect(wet).connect(main)
  const root = 45 + (seed % 5); const mode = MODES[seed % 4]; const prog = PROG[(seed >> 1) % 4]; const beat = calm ? 0.8 : 60 / 104; const bar = beat * 4; const n = Math.ceil(secs / bar)
  const tone = (f: number, t: number, d: number, g: number, type: OscillatorType, cut: number, echo = false) => { const o = a.createOscillator(); const e = a.createGain(); const q = a.createBiquadFilter(); o.type = type; o.frequency.value = f; q.frequency.value = cut; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + Math.min(0.9, d * 0.3)); e.gain.setValueAtTime(g, t + d * 0.55); e.gain.linearRampToValueAtTime(0, t + d); o.connect(q).connect(e).connect(main); if (echo) e.connect(dl); o.start(t); o.stop(t + d + 0.05) }
  const pluck = (f: number, t: number, g: number) => { const o = a.createOscillator(); const e = a.createGain(); o.type = 'triangle'; o.frequency.value = f; e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + 0.006); e.gain.exponentialRampToValueAtTime(0.0004, t + 0.62); o.connect(e); e.connect(main); e.connect(dl); o.start(t); o.stop(t + 0.7) }
  const kick = (t: number, g: number) => { const o = a.createOscillator(); const e = a.createGain(); o.frequency.setValueAtTime(112, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12); e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(0.0006, t + 0.32); o.connect(e).connect(main); o.start(t); o.stop(t + 0.35) }
  let r = (seed * 7919 + 13) >>> 0; const rnd = () => { r = (Math.imul(r, 1664525) + 1013904223) >>> 0; return r / 4294967296 }
  for (let b = 0; b < n; b++) {
    const t = at + b * bar; if (t > at + secs - 0.5) break; const base = root + prog[b % 4]; mode.slice(0, 4).forEach((x, i) => { tone(F(base + 12 + x), t, bar * 1.25, 0.05, 'sawtooth', 520 + i * 90); tone(F(base + 12 + x) * 1.004, t, bar * 1.25, 0.04, 'sawtooth', 480) }); tone(F(base - 12), t, bar * 1.02, 0.17, 'sine', 900)
    const full = !calm && b > 1 && b < n - 2; if (b > 0) for (let i = 0; i < (calm ? 4 : 8); i++) if (rnd() > (calm ? 0.45 : 0.3)) pluck(F(base + 24 + mode[Math.floor(rnd() * mode.length)] + (rnd() > 0.8 ? 12 : 0)), t + (i * bar) / (calm ? 4 : 8), 0.055 + rnd() * 0.03)
    if (full) for (let i = 0; i < 4; i++) kick(t + i * beat, 0.42)
  }
  return () => { const t = a.currentTime; main.gain.cancelScheduledValues(t); main.gain.setValueAtTime(main.gain.value, t); main.gain.linearRampToValueAtTime(0, t + 0.35); setTimeout(() => main.disconnect(), 500) }
}
