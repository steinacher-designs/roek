import { AutoProcessor, AutoTokenizer, RawImage, VisionEncoderDecoderModel, env } from '@huggingface/transformers'

env.allowLocalModels = false
const ID = 'Xenova/trocr-small-handwritten'
type M = { p: Awaited<ReturnType<typeof AutoProcessor.from_pretrained>>; t: Awaited<ReturnType<typeof AutoTokenizer.from_pretrained>>; m: Awaited<ReturnType<typeof VisionEncoderDecoderModel.from_pretrained>> }
let ready: Promise<M> | null = null
const load = () => {
  const size = new Map<string, [number, number]>()
  const progress_callback = (e: { status: string; file?: string; loaded?: number; total?: number }) => { if (e.status !== 'progress' || !e.file) return; size.set(e.file, [e.loaded ?? 0, e.total ?? 0]); let a = 0; let b = 0; size.forEach(([x, y]) => { a += x; b += y }); postMessage({ type: 'load', mb: a / 1e6, share: a / Math.max(b, 64e6) }) }
  return Promise.all([AutoProcessor.from_pretrained(ID, { progress_callback } as never), AutoTokenizer.from_pretrained(ID, { progress_callback } as never), VisionEncoderDecoderModel.from_pretrained(ID, { dtype: 'q8', progress_callback } as never)]).then(([p, t, m]) => ({ p, t, m }))
}
onmessage = async (e: MessageEvent<ImageData>) => {
  try {
    ready ??= load(); const { p, t, m } = await ready; const i = e.data
    const img = new RawImage(new Uint8ClampedArray(i.data), i.width, i.height, 4).rgb(); const { pixel_values } = await (p as unknown as (x: RawImage) => Promise<{ pixel_values: unknown }>)(img)
    const out = await (m as unknown as { generate: (o: unknown) => Promise<unknown> }).generate({ inputs: pixel_values, max_new_tokens: 48 })
    // Das Modell liefert keine verlässliche Sicherheit je Zeichen, deshalb gilt jede Zeile als zu prüfen
    postMessage({ type: 'text', text: t.batch_decode(out as never, { skip_special_tokens: true })[0] ?? '', conf: 60 })
  } catch (x) { ready = null; postMessage({ type: 'error', error: /fetch|network/i.test(String(x)) ? 'Das Handschriftmodell konnte nicht geladen werden. Dafür brauchst du einmalig Internet.' : String((x as Error)?.message ?? x) }) }
}
