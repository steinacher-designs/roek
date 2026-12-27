import type { RecapInfo, Slide } from '../lib/recap'
import { db } from '../lib/db'
import { dayKey, num, plural } from '../lib/format'
import { paint } from './cover'
import { cfgOf, type Cover } from './model'
import { ORIG } from './originals'
import { autoCover } from './ui'

/** Seiten für Rückblicke. Gezählt wird, was wirklich im Trainingsbuch steht. Geteilt wird davon höchstens das Poster. */
export async function studioSlides(r: RecapInfo, name: string): Promise<Slide[]> {
  const s = await db.settings.get('main'); if (!s?.ext.studio || !cfgOf(s.studio).wrapped) return []
  const inR = (t?: number | null) => !!t && dayKey(t) >= r.from && dayKey(t) <= r.to; const runs = await db.runs.toArray(); const done = (await db.sessions.where('status').equals('done').toArray()).filter(x => inR(x.startedAt)); const acts = (await db.activities.toArray()).filter(a => a.day >= r.from && a.day <= r.to)
  const units = runs.map(q => { const t = new Set(Object.values(q.tpl)); const l = done.filter(x => x.templateId && t.has(x.templateId)); const a = acts.filter(x => x.templateId && t.has(x.templateId)); return { q, n: l.length + a.length, live: l.filter(x => x.live).length } }).filter(x => x.n > 0); if (!units.length) return []
  const by = new Map<string, { name: string; n: number; q: (typeof runs)[0] }>(); units.forEach(u => { const o = by.get(u.q.ref); by.set(u.q.ref, { name: u.q.name, n: (o?.n ?? 0) + u.n, q: u.q }) }); const top = [...by.values()].sort((a, b) => b.n - a.n)
  const programs = await db.programs.toArray(); const covers = await db.covers.toArray(); const cols = (await db.collections.toArray()).filter(c => inR(c.created)); const own = covers.filter(c => c.own && inR(c.created)); const found = programs.filter(p => p.kind === 'saved' && inR(p.created)).length; const fin = runs.filter(q => q.status === 'done' && inR(q.end)); const joint = units.reduce((n, u) => n + u.live, 0)
  const maker = new Map<string, number>(); units.forEach(u => { const m = ORIG.has(u.q.ref) || /^d-/.test(u.q.ref) ? 'RØK Originals' : u.q.origin?.by || 'Du selbst'; maker.set(m, (maker.get(m) ?? 0) + u.n) }); const best = [...maker].sort((a, b) => b[1] - a[1])[0]
  const rows = ([['Einheiten aus Programmen', num(units.reduce((n, u) => n + u.n, 0), 0)], fin.length && ['Programme beendet', num(fin.length, 0)], found && ['Entdeckt und gespeichert', num(found, 0)], own.length && ['Eigene Cover', num(own.length, 0)], cols.length && ['Sammlungen', num(cols.length, 0)], joint && ['Zu zweit trainiert', num(joint, 0)], best && ['Am liebsten von', best[0].slice(0, 22)]] as ([string, string] | 0 | undefined)[]).filter(x => !!x)
  const out: Slide[] = []; if (r.kind === 'month') return rows.length > 1 ? [{ id: 'studio', kind: 'overview', title: 'Dein Studio', name, rows }] : []
  // Poster aus den Covern der Programme und Sammlungen dieses Zeitraums
  const l: Cover[] = []; for (const t of top) { const c = t.q.cover ? covers.find(x => x.id === t.q.cover)?.doc : ORIG.get(t.q.ref)?.cover; l.push(c ?? (t.q.pic ? { v: 1, bg: '#191b18', pic: { src: t.q.pic, x: 0, y: 0, zoom: 1, bright: 1, contrast: 1, bw: false, blur: 0 }, grain: 0, layers: [] } : autoCover(t.name, t.q.doc.desc, t.q.doc.color))) }
  for (const c of [...own, ...cols.flatMap(x => covers.filter(y => y.id === x.cover))]) if (l.length < 12 && !l.includes(c.doc)) l.push(c.doc)
  const imgs: HTMLCanvasElement[] = []; for (const c of l.slice(0, 12)) { const cv = document.createElement('canvas'); cv.width = 432; cv.height = 540; try { await paint(cv, c); imgs.push(cv) } catch { /* Cover auslassen */ } }
  if (imgs.length) out.push({ id: 'poster', kind: 'covers', title: `Dein ${r.year} in Covern`, imgs, line: imgs.length === 1 ? top[0].name : `${plural(top.length, 'Programm', 'Programme')}, ${plural(own.length, 'eigenes Cover', 'eigene Cover')}` })
  if (top.length > 1) out.push({ id: 'top5', kind: 'list', title: 'Deine Programme', items: top.slice(0, 5).map(t => [t.name.slice(0, 26), String(t.n)]), line: 'Einheiten je Programm' }); out.push({ id: 'studio', kind: 'overview', title: 'Studio', name, rows }); return out
}
