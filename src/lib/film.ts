import { drawFrame, settled, slideSec, SW, type Deck } from './scene'
import { playScore } from './score'

const H = 1920; const FPS = 30
export const filmSec = (d: Deck) => d.slides.reduce((n, _, i) => n + slideSec(d, i), 0)
type Vc = { codec: string; mux: 'avc' | 'vp9' }
/** H.264 spielt überall, auch in WhatsApp und Instagram. VP9 nur als Ausweg für Browser ohne H.264. */
async function videoCodec(): Promise<Vc | null> {
  if (typeof VideoEncoder === 'undefined') return null
  for (const c of [{ codec: 'avc1.640028', mux: 'avc' }, { codec: 'avc1.4d0028', mux: 'avc' }, { codec: 'avc1.42e028', mux: 'avc' }, { codec: 'vp09.00.40.08', mux: 'vp9' }] as Vc[]) try { if ((await VideoEncoder.isConfigSupported({ codec: c.codec, width: SW, height: H, bitrate: 5e6, framerate: FPS })).supported) return c } catch { /* nächster */ }
  return null
}
export const canFilm = () => typeof VideoEncoder !== 'undefined' || typeof MediaRecorder !== 'undefined'
const render = async (secs: number, seed: number, calm: boolean) => { const a = new OfflineAudioContext(2, Math.ceil(secs * 48000), 48000); playScore(a, a.destination, secs, seed, calm, 0); return a.startRendering() }
/** Ganzen Rückblick als MP4. Läuft vollständig auf dem Gerät. */
export async function makeFilm(d: Deck, o: { sound: boolean; seed: number; progress: (p: number) => void; stop: () => boolean }): Promise<{ blob: Blob; ext: string; silent: boolean }> {
  const c = document.createElement('canvas'); c.width = SW; c.height = H; const x = c.getContext('2d')!; const secs = filmSec(d); const total = Math.round(secs * FPS)
  const pos = (f: number) => { let t = f / FPS; let i = 0; while (i < d.slides.length - 1 && t >= slideSec(d, i)) { t -= slideSec(d, i); i++ } return { i, t } }
  const vc = await videoCodec(); if (!vc) return record(d, c, x, secs, pos, o)
  const { Muxer, ArrayBufferTarget } = await import('mp4-muxer'); let audio: AudioBuffer | null = null
  if (o.sound && typeof AudioEncoder !== 'undefined') try { if ((await AudioEncoder.isConfigSupported({ codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 128000 })).supported) audio = await render(secs, o.seed, d.look.calm) } catch { /* dann ohne Ton */ }
  const mux = new Muxer({ target: new ArrayBufferTarget(), fastStart: 'in-memory', video: { codec: vc.mux, width: SW, height: H, frameRate: FPS }, ...(audio ? { audio: { codec: 'aac' as const, sampleRate: 48000, numberOfChannels: 2 } } : {}) })
  let err: Error | null = null; const v = new VideoEncoder({ output: (k, m) => mux.addVideoChunk(k, m), error: e => { err = e } }); v.configure({ codec: vc.codec, width: SW, height: H, bitrate: 5e6, framerate: FPS })
  let held = -1; for (let f = 0; f < total; f++) {
    if (err) throw err; if (o.stop()) { v.close(); throw new Error('abgebrochen') }
    const { i, t } = pos(f); if (!settled(d, i, t) || held !== i) drawFrame(x, H, d, i, t, i ? i - 1 : null); held = settled(d, i, t) ? i : -1; const vf = new VideoFrame(c, { timestamp: Math.round((f * 1e6) / FPS), duration: Math.round(1e6 / FPS) }); v.encode(vf, { keyFrame: f % (FPS * 2) === 0 }); vf.close()
    while (v.encodeQueueSize > 6) await new Promise(ok => setTimeout(ok, 4)); if (f % 5 === 0) { o.progress(f / total); await new Promise(ok => setTimeout(ok, 0)) }
  }
  await v.flush(); if (err) throw err
  if (audio) { const e = new AudioEncoder({ output: (k, m) => mux.addAudioChunk(k, m), error: q => { err = q } }); e.configure({ codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 128000 }); const L = audio.getChannelData(0); const R = audio.getChannelData(1); const N = 4800; for (let s = 0; s < L.length; s += N) { const n = Math.min(N, L.length - s); const b = new Float32Array(n * 2); b.set(L.subarray(s, s + n), 0); b.set(R.subarray(s, s + n), n); const q = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((s / 48000) * 1e6), data: b }); e.encode(q); q.close() } await e.flush(); if (err) throw err }
  mux.finalize(); o.progress(1); return { blob: new Blob([mux.target.buffer], { type: 'video/mp4' }), ext: 'mp4', silent: !!o.sound && !audio }
}
/** Ältere Browser: in Echtzeit mitschneiden */
async function record(d: Deck, c: HTMLCanvasElement, x: CanvasRenderingContext2D, secs: number, pos: (f: number) => { i: number; t: number }, o: Parameters<typeof makeFilm>[1]) {
  if (typeof MediaRecorder === 'undefined') throw new Error('Dieser Browser kann keine Videos erstellen. Die einzelnen Seiten lassen sich als Bild teilen.')
  const type = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)) ?? ''; const st = c.captureStream(FPS); let ac: AudioContext | null = null
  if (o.sound) { ac = new AudioContext(); const dst = ac.createMediaStreamDestination(); playScore(ac, dst, secs, o.seed, d.look.calm); dst.stream.getAudioTracks().forEach(t => st.addTrack(t)) }
  const parts: Blob[] = []; const r = new MediaRecorder(st, { mimeType: type || undefined, videoBitsPerSecond: 5e6 }); r.ondataavailable = e => { if (e.data.size) parts.push(e.data) }; const end = new Promise<void>(ok => { r.onstop = () => ok() }); r.start(1000); const t0 = performance.now()
  await new Promise<void>((ok, no) => { const go = () => { const s = (performance.now() - t0) / 1000; if (o.stop()) { r.stop(); return no(new Error('abgebrochen')) } if (s >= secs) return ok(); const { i, t } = pos(s * FPS); drawFrame(x, H, d, i, t, i ? i - 1 : null); o.progress(s / secs); requestAnimationFrame(go) }; go() })
  r.stop(); await end; void ac?.close(); return { blob: new Blob(parts, { type: r.mimeType }), ext: r.mimeType.includes('mp4') ? 'mp4' : 'webm', silent: false }
}
export async function shareFile(blob: Blob, name: string): Promise<'shared' | 'saved' | 'cancel'> {
  const f = new File([blob], name, { type: blob.type })
  if (navigator.canShare?.({ files: [f] })) try { await navigator.share({ files: [f] }); return 'shared' } catch (e) { if ((e as Error).name === 'AbortError') return 'cancel' }
  saveFile(blob, name); return 'saved'
}
export function saveFile(blob: Blob, name: string) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 20000) }
