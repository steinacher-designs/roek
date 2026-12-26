import { InferenceSession, Tensor } from 'onnxruntime-web/wasm'

/* Handschrifterkennung mit TrOCR, vollständig auf dem Gerät. Bildteil einmal je Zeile, danach entsteht der Text Zeichenstück für Zeichenstück. */
const MODEL = 'https://huggingface.co/Xenova/trocr-small-handwritten/resolve/main/'
const FILES = ['tokenizer.json', 'onnx/encoder_model_quantized.onnx', 'onnx/decoder_model_merged_quantized.onnx'] as const
/** Name unverändert, damit bereits geladene Modelle weiter gelten */
const CACHE = 'transformers-cache'
const SIZE = 384; const LAYERS = 6; const HEADS = 8; const DIM = 32; const START = 2; const END = 2; const MAX = 48
type M = { vocab: string[]; special: Set<number>; enc: InferenceSession; dec: InferenceSession }

const seen = new Map<string, [number, number]>()
const report = (f: string, a: number, b: number) => { seen.set(f, [a, b]); let x = 0; let y = 0; seen.forEach(([p, q]) => { x += p; y += q }); postMessage({ type: 'load', mb: x / 1e6, share: x / Math.max(y, 64e6) }) }
async function file(name: string): Promise<Uint8Array<ArrayBuffer>> {
  const url = MODEL + name; const c = await caches.open(CACHE).catch(() => null); const hit = await c?.match(url); if (hit) return new Uint8Array(await hit.arrayBuffer())
  const r = await fetch(url); if (!r.ok || !r.body) throw new Error(`network ${r.status}`)
  const total = Number(r.headers.get('content-length')) || 0; const parts: Uint8Array<ArrayBuffer>[] = []; let n = 0
  for (const rd = r.body.getReader(); ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; report(name, n, Math.max(total, n)) }
  const out = new Uint8Array(n); let i = 0; for (const p of parts) { out.set(p, i); i += p.length }
  // Bei vollem Speicher läuft die Erkennung trotzdem, das Modell wird dann nur nicht behalten
  await c?.put(url, new Response(out, { headers: { 'content-length': String(n), 'content-type': r.headers.get('content-type') ?? 'application/octet-stream' } })).catch(() => {})
  return out
}
async function load(): Promise<M> {
  const [tok, enc, dec] = await Promise.all(FILES.map(file)); const t = JSON.parse(new TextDecoder().decode(tok)) as { model: { vocab: [string, number][] }; added_tokens: { id: number; special: boolean }[] }
  const opt = { executionProviders: ['wasm'] }
  return { vocab: t.model.vocab.map(v => v[0]), special: new Set(t.added_tokens.filter(a => a.special).map(a => a.id)), enc: await InferenceSession.create(enc, opt), dec: await InferenceSession.create(dec, opt) }
}
/** Zeile auf 384 × 384 bringen, Farbwerte von -1 bis 1, nach Farbkanälen getrennt */
function pixels(i: ImageData) {
  const a = new OffscreenCanvas(i.width, i.height); a.getContext('2d')!.putImageData(i, 0, 0); const b = new OffscreenCanvas(SIZE, SIZE).getContext('2d')!; b.drawImage(a, 0, 0, SIZE, SIZE)
  const d = b.getImageData(0, 0, SIZE, SIZE).data; const n = SIZE * SIZE; const out = new Float32Array(3 * n); for (let p = 0; p < n; p++) for (let c = 0; c < 3; c++) out[c * n + p] = (Math.fround(d[p * 4 + c] * 0.00392156862745098) - 0.5) / 0.5
  return new Tensor('float32', out, [1, 3, SIZE, SIZE])
}
async function read(m: M, i: ImageData): Promise<string> {
  const hidden = (await m.enc.run({ pixel_values: pixels(i) })).last_hidden_state; const ids: number[] = []; let last = START
  const past: Record<string, Tensor> = {}; for (let l = 0; l < LAYERS; l++) for (const w of ['decoder', 'encoder']) for (const k of ['key', 'value']) past[`past_key_values.${l}.${w}.${k}`] = new Tensor('float32', new Float32Array(0), [1, HEADS, 0, DIM])
  while (ids.length < MAX) {
    const more = ids.length > 0; const r = await m.dec.run({ input_ids: new Tensor('int64', BigInt64Array.of(BigInt(last)), [1, 1]), encoder_hidden_states: hidden, use_cache_branch: new Tensor('bool', [more], [1]), ...past })
    // Die Bildmerkmale ändern sich nach dem ersten Schritt nicht mehr
    for (const [k, v] of Object.entries(r)) if (k.startsWith('present.') && !(more && k.includes('.encoder.'))) past[k.replace('present', 'past_key_values')] = v
    const s = r.logits.data as Float32Array; last = 0; for (let j = 1; j < s.length; j++) if (s[j] > s[last]) last = j
    if (last === END) break; ids.push(last)
  }
  return ids.filter(x => !m.special.has(x)).map(x => m.vocab[x] ?? '').join('').replace(/▁/g, ' ').replace(/^ /, '').replace(/ ([.?!,])/g, '$1').replace(/ ' /g, "'").replace(/ ('(?:m|s|ve|re)|n't)/g, '$1')
}
let ready: Promise<M> | null = null
onmessage = async (e: MessageEvent<ImageData>) => {
  try {
    ready ??= load(); const text = await read(await ready, e.data)
    // Das Modell liefert keine verlässliche Sicherheit je Zeichen, deshalb gilt jede Zeile als zu prüfen
    postMessage({ type: 'text', text, conf: 60 })
  } catch (x) { ready = null; postMessage({ type: 'error', error: /fetch|network|load failed/i.test(String(x)) ? 'Das Handschriftmodell konnte nicht geladen werden. Dafür brauchst du einmalig Internet.' : String((x as Error)?.message ?? x) }) }
}
