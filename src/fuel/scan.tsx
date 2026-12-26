import { useEffect, useRef, useState } from 'react'
import { Flashlight, FlashlightOff, Images } from 'lucide-react'
import { Btn, Sheet } from '../ui/kit'
import { local, normCode, validCode } from './foods'

type Det = (src: HTMLVideoElement | ImageBitmap | HTMLCanvasElement) => Promise<{ text: string; format: string }[]>
let engine: Promise<{ det: Det; native: boolean }> | null = null
interface Native { detect: (s: CanvasImageSource) => Promise<{ rawValue: string; format: string }[]> }
/** Eingebaute Erkennung des Browsers, sonst die mitgelieferte Bibliothek. Bilder verlassen das Gerät nicht. */
export function detector(force = false) {
  if (force) return wasm(); engine ??= (async () => {
    const B = (globalThis as { BarcodeDetector?: { new (o: { formats: string[] }): Native; getSupportedFormats: () => Promise<string[]> } }).BarcodeDetector
    if (B) try { const f = await B.getSupportedFormats(); if (f.includes('ean_13') && f.includes('ean_8')) { const d = new B({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'].filter(x => f.includes(x)) }); return { native: true, det: async (s: Parameters<Det>[0]) => (await d.detect(s)).map(r => ({ text: r.rawValue, format: r.format })) } } } catch { /* Ersatz */ }
    return wasm()
  })(); return engine
}
let wz: Promise<{ det: Det; native: boolean }> | null = null
const wasm = () => (wz ??= (async () => {
  const { prepareZXingModule, readBarcodes } = await import('zxing-wasm/reader'); const bin = await (await local('zxing_reader.wasm')).arrayBuffer(); await prepareZXingModule({ overrides: { wasmBinary: bin }, fireImmediately: true })
  const c = document.createElement('canvas'); const x = c.getContext('2d', { willReadFrequently: true })!
  return { native: false, det: async (s: Parameters<Det>[0]) => { const w = 'videoWidth' in s ? s.videoWidth : s.width; const h = 'videoHeight' in s ? s.videoHeight : s.height; if (!w || !h) return []; const k = Math.min(1, 1280 / Math.max(w, h)); c.width = Math.round(w * k); c.height = Math.round(h * k); x.drawImage(s, 0, 0, c.width, c.height); return (await readBarcodes(x.getImageData(0, 0, c.width, c.height), { formats: ['EAN-13', 'EAN-8', 'UPC-A', 'UPC-E'], tryHarder: true, tryRotate: true, maxNumberOfSymbols: 1 })).filter(r => r.isValid).map(r => ({ text: r.text, format: r.format })) } }
})().catch(e => { wz = null; engine = null; throw e }))
/** Strichcode in einem Foto finden */
export async function codeInImage(f: Blob, force = false): Promise<string | null> { const b = await createImageBitmap(f); try { for (const w of [force, true]) { const r = (await (await detector(w)).det(b)).map(x => normCode(x.text, x.format)).find(validCode); if (r) return r } return null } finally { b.close() } }

export function BarcodeSheet({ onCode, onClose, over }: { onCode: (c: string) => void; onClose: () => void; over?: boolean }) {
  const v = useRef<HTMLVideoElement>(null); const pic = useRef<HTMLInputElement>(null); const [err, setErr] = useState(''); const [t, setT] = useState(''); const [light, setLight] = useState<boolean | null>(null); const track = useRef<MediaStreamTrack | null>(null); const cb = useRef(onCode); cb.current = onCode; const done = useRef(false)
  const hit = (c: string) => { if (done.current) return; done.current = true; navigator.vibrate?.(18); cb.current(c) }
  useEffect(() => {
    let on = true; let st: MediaStream | null = null; let tm = 0
    void (async () => {
      if (!navigator.mediaDevices?.getUserMedia) return setErr('Dieser Browser gibt die Kamera nicht frei. Du kannst ein Foto auswählen oder die Nummer eintippen.')
      try { st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }) } catch (e) { const n = (e as Error).name; return on ? setErr(n === 'NotAllowedError' ? 'Der Zugriff auf die Kamera ist gesperrt. Du kannst ihn in den Einstellungen des Browsers erlauben, ein Foto wählen oder die Nummer eintippen.' : 'Es wurde keine Kamera gefunden. Wähle ein Foto oder tippe die Nummer ein.') : undefined }
      const el = v.current; if (!on || !el) { st.getTracks().forEach(x => x.stop()); return } track.current = st.getVideoTracks()[0]; if ((track.current.getCapabilities?.() as { torch?: boolean } | undefined)?.torch) setLight(false); el.srcObject = st; await el.play().catch(() => {})
      let last = ''; let d: Awaited<ReturnType<typeof detector>>; try { d = await detector() } catch { return on ? setErr('Der Scanner konnte nicht geladen werden. Tippe die Nummer ein.') : undefined }
      // Zweimal derselbe Wert mit gültiger Prüfziffer, dann erst zählt er
      const loop = async () => { if (!on || done.current) return; try { const r = (await d.det(el)).map(x => normCode(x.text, x.format)).find(validCode); if (r) { if (r === last) return hit(r); last = r } } catch { /* nächstes Bild */ } tm = window.setTimeout(loop, last ? 60 : 130) }; void loop()
    })(); return () => { on = false; clearTimeout(tm); st?.getTracks().forEach(x => x.stop()); track.current = null }
  }, [])
  const c = normCode(t); const ok = validCode(c); const full = /^(\d{8}|\d{12,13})$/.test(t)
  return <Sheet title="Barcode" onClose={onClose} over={over} footer={<Btn className="w-full" disabled={!ok} onClick={() => hit(c)}>Suchen</Btn>}>
    {err ? <p className="leading-relaxed text-[var(--ink-2)] py-3" role="alert">{err}</p> : <div className="relative rounded-[22px] overflow-hidden bg-black aspect-[4/3]"><video ref={v} playsInline muted className="absolute inset-0 w-full h-full object-cover" aria-label="Kamerabild" /><span className="absolute left-[12%] right-[12%] top-[34%] bottom-[34%] rounded-[16px]" style={{ boxShadow: '0 0 0 1.5px rgba(233,232,225,.75), 0 0 0 999px rgba(8,9,8,.42)' }} aria-hidden />{light != null && <button className="pill press absolute right-3 bottom-3" aria-label={light ? 'Licht aus' : 'Licht an'} onClick={() => { void track.current?.applyConstraints({ advanced: [{ torch: !light } as MediaTrackConstraintSet] }); setLight(!light) }}>{light ? <FlashlightOff size={18} strokeWidth={1.6} /> : <Flashlight size={18} strokeWidth={1.6} />}</button>}</div>}
    <div className="flex gap-2 mt-4"><input className="field mono flex-1" aria-label="Barcode-Nummer" inputMode="numeric" autoComplete="off" placeholder="Nummer eintippen" value={t} onChange={e => setT(e.target.value.replace(/\D/g, '').slice(0, 13))} onKeyDown={e => { if (e.key === 'Enter' && ok) hit(c) }} /><button className="pill press !w-12 !h-12" aria-label="Aus Foto lesen" onClick={() => pic.current?.click()}><Images size={18} strokeWidth={1.6} /></button></div>{full && !ok && <p className="sub mt-2 px-1" role="alert">Die Prüfziffer passt nicht. Bitte die Nummer noch einmal vergleichen.</p>}
    <input ref={pic} type="file" accept="image/*" hidden onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; const r = await codeInImage(f).catch(() => null); if (r) hit(r); else setErr('In diesem Foto wurde kein lesbarer Barcode gefunden. Tippe die Nummer ein.') }} /></Sheet>
}
