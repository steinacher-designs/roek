import type { Exercise, Session, Template, WSet } from './types'
import { isWork, sessionStats, setLabels } from './calc'
import { clock, dateFull, dateLong, hms, kg, num, toDisp, unitFor, unitLabel, type Unit } from './format'
import { download } from './backup'

// Eigene Fassung des Zeichens als Vektor, damit das PDF ohne eingebettete Schrift auskommt
type Doc = InstanceType<typeof import('jspdf').jsPDF>
const INK = '#1b1e1c'; const GREY = '#72756c'; const LINE = '#cfcdc2'; const OLIVE = '#6c7459'
const safe = (s: string) => s.replace(/[–—]/g, '-').replace(/−/g, '-').replace(/[„“”]/g, '"').replace(/≈/g, 'ca.').replace(/[^\x20-\xff\n]/g, '')
function mark(p: Doc, x: number, y: number, h: number) {
  const k = h / 100; p.setDrawColor(INK); p.setLineWidth(13 * k)
  p.line(x + 7 * k, y, x + 7 * k, y + 100 * k); p.line(x, y + 6.5 * k, x + 34 * k, y + 6.5 * k); p.line(x, y + 50 * k, x + 34 * k, y + 50 * k)
  const arc = (cx: number, cy: number, r: number, a: number, b: number, n = 26) => { for (let i = 0; i < n; i++) { const u = a + ((b - a) * i) / n; const v = a + ((b - a) * (i + 1.15)) / n; p.line(x + (cx + r * Math.cos(u)) * k, y + (cy + r * Math.sin(u)) * k, x + (cx + r * Math.cos(v)) * k, y + (cy + r * Math.sin(v)) * k) } }
  arc(34, 28.2, 21.7, -Math.PI / 2, Math.PI / 2); p.line(x + 33 * k, y + 50 * k, x + 56 * k, y + 100 * k)
  arc(118, 50, 43, -0.86, 1.88, 40); arc(118, 50, 43, 2.28, 5.02, 40); p.setLineWidth(9 * k); p.line(x + 92 * k, y + 100 * k, x + 144 * k, y)
  p.setLineWidth(13 * k); p.line(x + 181 * k, y, x + 181 * k, y + 100 * k); p.line(x + 228 * k, y, x + 192 * k, y + 50 * k); p.line(x + 192 * k, y + 50 * k, x + 228 * k, y + 100 * k)
}
class Sheet {
  y = 0
  constructor(public p: Doc) { this.page() }
  page() { this.p.setFillColor('#f4f3ee'); this.p.rect(0, 0, 210, 297, 'F'); mark(this.p, 18, 16, 6.2); this.y = 40 }
  need(h: number) { if (this.y + h > 280) { this.p.addPage(); this.page() } }
  text(s: string, x: number, o: { size?: number; bold?: boolean; color?: string; right?: boolean; w?: number } = {}) { this.p.setFont('helvetica', o.bold ? 'bold' : 'normal'); this.p.setFontSize(o.size ?? 10); this.p.setTextColor(o.color ?? INK); const l = o.w ? (this.p.splitTextToSize(safe(s), o.w) as string[]) : [safe(s)]; this.p.text(l, x, this.y, { align: o.right ? 'right' : 'left' }); return l.length }
  rule() { this.p.setDrawColor(LINE); this.p.setLineWidth(0.2); this.p.line(18, this.y, 192, this.y) }
  foot() { const n = this.p.getNumberOfPages(); for (let i = 1; i <= n; i++) { this.p.setPage(i); this.p.setFontSize(8); this.p.setTextColor(GREY); this.p.setFont('helvetica', 'normal'); this.p.text('Hybrid Training System', 18, 288); this.p.text(`${i} / ${n}`, 192, 288, { align: 'right' }) } }
  save(name: string) { this.foot(); const b = this.p.output('blob'); download(`${name.replace(/[^\p{L}\p{N} ._-]/gu, '')}.pdf`, b, 'application/pdf'); return b }
}
const make = async () => { const { jsPDF } = await import('jspdf'); return new Sheet(new jsPDF({ unit: 'mm', format: 'a4' })) }
const val = (x: WSet, kind: string, u: Unit) => (kind === 'time' ? clock(x.time ?? 0) : kind === 'distance' ? `${num(x.dist)} m${x.weight ? ` × ${kg(x.weight, u)}` : ''}` : kind === 'bw' || (!x.weight && kind !== 'weight') ? `${x.reps ?? '-'} Wdh.` : `${kind === 'bwplus' ? '+' : kind === 'assist' ? '-' : ''}${kg(x.weight, u)} × ${x.reps ?? '-'}`)

export async function sessionPdf(s: Session, bwVolume = false) {
  const d = await make(); const st = sessionStats(s, bwVolume)
  d.text(`${s.name}.`, 18, { size: 30, bold: true }); d.y += 8; d.text(`${dateLong(s.startedAt)} ${new Date(s.startedAt).getFullYear()}`, 18, { size: 11, color: GREY }); d.y += 13
  const f: [string, string][] = [[s.duration ? hms(s.duration) : '-', 'Dauer'], [String(st.exercises), 'Übungen'], [String(st.work), 'Arbeitssätze'], [String(st.reps), 'Wiederholungen'], [`${num(toDisp(st.workVolume), 0)} ${unitLabel()}`, 'Arbeitsvolumen']]
  f.forEach(([a], i) => d.text(a, 18 + i * 35.5, { size: 14, bold: true })); d.y += 5; f.forEach(([, b], i) => d.text(b, 18 + i * 35.5, { size: 8.5, color: GREY })); d.y += 11
  for (const e of s.exercises) {
    const done = e.sets.filter(x => x.done); if (!done.length) continue; const lb = setLabels(done); d.need(16 + done.length * 5.6); d.rule(); d.y += 7; d.text(e.name, 18, { size: 12, bold: true }); d.text(e.primary, 192, { size: 9, color: GREY, right: true }); d.y += 6.5
    done.forEach((x, i) => { d.need(7); d.text(lb[i], 18, { color: isWork(x) ? INK : OLIVE }); d.text(val(x, e.kind, unitFor(e.exerciseId)), 34); if (x.pct) d.text(`${num(x.pct, 0)} % von ${kg(x.ref, unitFor(e.exerciseId))}`, 90, { size: 9, color: GREY }); if (x.note) d.text(x.note, 192, { size: 9, color: GREY, right: true }); d.y += 5.6 }); if (e.note) { d.y += 0.5; const n = d.text(e.note, 18, { size: 9, color: GREY, w: 170 }); d.y += n * 4.2 } d.y += 2.5
  }
  if (s.notes) { d.need(20); d.rule(); d.y += 7; d.text('Notizen', 18, { bold: true }); d.y += 6; const n = d.text(s.notes, 18, { w: 170 }); d.y += n * 5 }
  return d.save(`RØK ${s.name} ${dateFull(s.startedAt)}`)
}
export function templatePdf(t: Template, ex: Map<string, Exercise>) { return planPdf([t], ex, `RØK ${t.name}`) }
export async function planPdf(ts: Template[], ex: Map<string, Exercise>, name = 'RØK Trainingsplan', head?: string[]) {
  const d = await make()
  ts.forEach((t, k) => {
    if (k) { d.p.addPage(); d.page() }
    if (head?.[k]) { d.y -= 6; d.text(head[k], 18, { size: 11, color: GREY }); d.y += 10 }
    d.text(`${t.name}.`, 18, { size: 30, bold: true }); d.y += 8; d.text(t.desc, 18, { size: 11, color: GREY }); d.y += 10
    if (t.sport !== 'strength') { const e = t.endurance ?? {}; const iv = e.intervals; const l = [e.km ? `Distanz ${num(e.km)} km` : '', e.min ? `Dauer ${num(e.min)} min` : '', iv ? `Einlaufen ${clock(iv.warm)}, ${iv.reps} × ${clock(iv.work)} mit ${clock(iv.rest)} Pause, Auslaufen ${clock(iv.cool)}` : ''].filter(Boolean); l.forEach(x => { d.text(x, 18, { size: 12 }); d.y += 7 }) }
    for (const i of t.items) {
      const e = ex.get(i.exerciseId); if (!e) continue; const lb = setLabels(i.sets); d.need(24); d.rule(); d.y += 7; d.text(e.de, 18, { size: 12, bold: true }); d.text([e.primary, e.equipment].join(', '), 192, { size: 9, color: GREY, right: true }); d.y += 6.5
      const uniq = i.sets.every(x => x.type === 'A' && x.repMin === i.sets[0].repMin && x.repMax === i.sets[0].repMax && x.weight === i.sets[0].weight)
      const r = (x: (typeof i.sets)[0]) => [x.time ? clock(x.time) : x.dist ? `${num(x.dist)} m` : x.repMax ? `${x.repMin && x.repMin !== x.repMax ? `${x.repMin}-` : ''}${x.repMax} Wdh.` : 'frei', x.weight ? kg(x.weight, unitFor(e.id)) : x.pct ? `${num(x.pct)} %` : ''].filter(Boolean).join(', ')
      if (uniq && i.sets.length) d.text(`${i.sets.length} × ${r(i.sets[0])}`, 18); else i.sets.forEach((x, n) => { d.need(6); d.text(lb[n], 18, { color: x.type === 'W' ? OLIVE : INK }); d.text(r(x), 34); if (n < i.sets.length - 1) d.y += 5.4 })
      if (i.rest) d.text(`Pause ${clock(i.rest)}`, 192, { size: 9, color: GREY, right: true }); d.y += 5.5
      // Leere Felder zum Eintragen von Hand
      d.need(9); i.sets.slice(0, 7).forEach((_, n) => { d.p.setDrawColor(LINE); d.p.setLineWidth(0.25); d.p.roundedRect(18 + n * 25, d.y - 2.5, 22.5, 7.5, 1.4, 1.4) }); d.y += 10
      if (i.note) { d.text(i.note, 18, { size: 9, color: GREY, w: 170 }); d.y += 5 }
    }
    if (t.notes) { d.need(16); d.rule(); d.y += 7; const n = d.text(t.notes, 18, { w: 170 }); d.y += n * 5 }
  })
  return d.save(name)
}
export async function yearPdf(year: number, rows: [string, string][], prs: string[]) {
  const d = await make(); d.y += 9; d.text(String(year), 18, { size: 54, bold: true }); d.y += 18
  for (const [a, b] of rows) { d.rule(); d.y += 9; d.text(a, 18, { size: 11, color: GREY }); d.text(b, 192, { size: 16, bold: true, right: true }); d.y += 5 }
  if (prs.length) { d.y += 8; d.text('Persönliche Rekorde', 18, { size: 13, bold: true }); d.y += 7; for (const p of prs) { d.need(6); d.text(p, 18); d.y += 5.5 } }
  return d.save(`RØK Jahresrückblick ${year}`)
}
