import type { Line } from '../notation'
import type { ScanTraining, Settings } from '../types'
import { z } from 'zod'
import { call } from '../cloud'
import { matchExercise } from '../notation'
import type { Exercise } from '../types'
import { findLines, fromUrl, toCanvas } from './image'

export type Progress = (text: string, share: number) => void
const base = () => new URL(`${import.meta.env.BASE_URL}ocr/`, location.href).href

/** Lokale Texterkennung für gedruckte Seiten. Alle Dateien liegen in der App, es wird nichts übertragen. */
export async function runTesseract(pages: string[], on: Progress): Promise<Line[]> {
  const { createWorker, PSM } = await import('tesseract.js'); let i = 0
  const w = await createWorker('deu', 1, { workerPath: `${base()}worker.min.js`, corePath: base(), langPath: base(), gzip: true, logger: m => { if (m.status === 'recognizing text') on(`Seite ${i + 1} von ${pages.length} wird gelesen`, (i + m.progress) / pages.length); else on('Erkennung wird vorbereitet', 0) } })
  try {
    await w.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, preserve_interword_spaces: '1' }); const out: Line[] = []
    for (; i < pages.length; i++) { const r = await w.recognize(pages[i], {}, { blocks: true, text: true }); for (const b of r.data.blocks ?? []) for (const p of b.paragraphs) for (const l of p.lines) { const text = l.text.trim(); if (text) out.push({ text, conf: l.confidence }) } }
    return out
  } finally { await w.terminate() }
}
/** Lokales Handschriftmodell (TrOCR). Wird einmalig geladen und danach auf dem Gerät ausgeführt. */
export async function runTrocr(pages: string[], on: Progress): Promise<Line[]> {
  const w = new Worker(new URL('./trocr.worker.ts', import.meta.url), { type: 'module' }); const out: Line[] = []
  const ask = (img: ImageData) => new Promise<{ text: string; conf: number }>((ok, no) => { w.onmessage = e => { const m = e.data; if (m.type === 'load') on(`Handschriftmodell wird geladen, ${Math.round(m.mb)} MB`, Math.min(0.99, m.share)); else if (m.type === 'text') ok(m); else if (m.type === 'error') no(new Error(m.error)) }; w.onerror = e => no(new Error(e.message || 'Das Modell konnte nicht gestartet werden.')); w.postMessage(img, [img.data.buffer]) })
  try {
    for (const [n, p] of pages.entries()) { const g = await fromUrl(p); const ls = findLines(g); if (!ls.length) continue; for (const [i, b] of ls.entries()) { const c = toCanvas(g, b.x, b.y, b.w, b.h); const r = await ask(c.getContext('2d')!.getImageData(0, 0, c.width, c.height)); on(`Seite ${n + 1}, Zeile ${i + 1} von ${ls.length}`, (n + (i + 1) / ls.length) / pages.length); if (r.text.trim()) out.push({ text: tidy(r.text), conf: r.conf }) } }
    return out
  } finally { w.terminate() }
}
/** Typische Verwechslungen des Modells innerhalb von Satzangaben */
export const tidy = (s: string) => s.trim().replace(/\s+([.,;:])/g, '$1').replace(/(\d)\s*([.,])\s*(\d)/g, '$1$2$3').replace(/(\d)\s*(?:\*|×|X)\s*(\d)/g, '$1 x $2').replace(/(\d)\s*\/\s*(\d)/g, '$1/$2').replace(/(\d)\s*(?:kq|kg\.|Kg|KG|k9)\b/g, '$1kg').replace(/(?<=\d)[oO](?=\b|\d)/g, '0').replace(/(\d)\s+%/g, '$1%').replace(/([^\d\s])[.]$/, '$1')

const U = z.array(z.string()).default([]); const N = z.number().finite().nonnegative().nullable()
const SetS = z.object({ type: z.enum(['W', 'A', 'D', 'F', 'B']).catch('A'), weight: N.catch(null), reps: N.catch(null), pct: N.catch(null), rest: N.catch(null), unsure: U })
export const VisionSchema = z.object({ trainings: z.array(z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().catch(null), name: z.string().default(''), notes: z.string().default(''), unsure: U, exercises: z.array(z.object({ name: z.string(), note: z.string().default(''), unsure: U, sets: z.array(SetS) })) })) })
/** Antwort des Bilddienstes gegen das Schema prüfen. Fehlendes bleibt leer und wird markiert. */
export function fromVision(raw: unknown, lib: Pick<Exercise, 'id' | 'de' | 'en'>[]): ScanTraining[] {
  return VisionSchema.parse(raw).trainings.map(t => ({ date: t.date, name: t.name, notes: t.notes, unsure: [...new Set([...t.unsure, ...(t.date ? [] : ['date'])])], exercises: t.exercises.map(e => { const m = matchExercise(e.name, lib); return { name: e.name, note: e.note, exerciseId: m?.id ?? null, unsure: [...new Set([...e.unsure, ...(!m || m.score < 0.75 ? ['name'] : [])])], sets: e.sets.map(s => ({ ...s, unsure: [...new Set([...s.unsure, ...(s.reps == null ? ['reps'] : []), ...(s.weight == null ? ['weight'] : []), ...((s.weight ?? 0) > 500 ? ['weight'] : []), ...((s.reps ?? 0) > 50 ? ['reps'] : [])])] })) } }) })).filter(t => t.exercises.length)
}
export async function runVision(st: Settings, pages: string[], lib: Exercise[], on: Progress): Promise<ScanTraining[]> { on('Seiten werden ausgewertet', 0.4); return fromVision(await call(st, 'scan', { consent: st.visionConsent, images: pages.map(p => p.split(',')[1]) }), lib) }
