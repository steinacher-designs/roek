import type { Slide } from '../lib/recap'
import type { RecapInfo } from '../lib/recap'
import { db } from '../lib/db'
import { num } from '../lib/format'
import { dayState, fuelOf, kcal, sum, total } from './core'

/** Eine Seite für Rückblicke, nur nach Freigabe in den Einstellungen. Geteilte Bilder und Videos enthalten sie nicht. */
export async function fuelSlide(r: RecapInfo, name: string): Promise<Slide | null> {
  const s = await db.settings.get('main'); const cfg = fuelOf(s?.fuel); if (!s?.ext.fuel || !cfg.wrapped) return null; const l = await db.foodlog.where('day').between(r.from, r.to, true, true).filter(e => !e.plan && e.kind !== 'free').toArray(); const rows = new Map((await db.fooddays.where('id').between(r.from, r.to, true, true).toArray()).map(x => [x.id, x])); const by = new Map<string, typeof l>(); l.forEach(e => by.set(e.day, [...(by.get(e.day) ?? []), e]))
  const full = [...by].filter(([k, x]) => dayState(cfg, x, rows.get(k)?.state) === 'full').map(([, x]) => sum(x.map(total)).n); if (full.length < 5) return null; const mean = (k: 'kcal' | 'p') => { const v = full.map(x => x[k]).filter((x): x is number => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null }; const top = new Map<string, number>(); l.filter(e => e.kind === 'recipe').forEach(e => top.set(e.name, (top.get(e.name) ?? 0) + 1)); const best = [...top].sort((a, b) => b[1] - a[1])[0]; const p = mean('p'); const own = top.size
  return { id: 'fuel', kind: 'overview', title: 'Deine Küche', name, rows: ([['Vollständige Tage', num(full.length, 0)], ['kcal im Schnitt', kcal(mean('kcal'))], p != null && ['Protein im Schnitt', `${num(Math.round(p), 0)} g`], own > 1 && ['Verschiedene Gerichte', num(own, 0)], best && best[1] > 1 && best[0].length < 26 && ['Am öftesten', best[0]]] as ([string, string] | false | undefined)[]).filter(x => !!x) }
}
