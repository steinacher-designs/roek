import type { Nut } from '../lib/types'
import { NONE, type NKey } from './core'

/* Liest die Nährwerttabelle einer Packung aus erkannten Textzeilen. Unsicheres wird markiert, nie ergänzt. */
export interface Col { per: '100g' | '100ml' | 'portion'; g: number | null; n: Nut; kj: number | null }
export interface LabelRead { cols: Col[]; unsure: Set<NKey>; found: number }
const ROWS: [NKey, RegExp][] = [['sat', /ges[äa]t+i[gq]|saturat|satur/i], ['sug', /zucker|sugar/i], ['fib', /ballast|fib(re|er)/i], ['p', /eiwei|protein/i], ['salt', /\bsalz|\bsalt/i], ['c', /kohlenh|carbo|glucid/i], ['f', /\bfett\b|\bfat\b|^\W*fe[tl]{2}/i]]
const clean = (s: string) => s.replace(/(?<=\d)[oO](?=[\d,.]|\b)/g, '0').replace(/(?<=[\d,.])[lI|](?=\d)/g, '1').replace(/\b[oO](?=[.,]\d)/g, '0').replace(/(\d)\s*([.,])\s*(\d)/g, '$1$2$3').replace(/(\d)[ ']?(\d{3})(?=\s*k[jJ])/g, '$1$2').replace(/k[ \-]?ca[l1I]/gi, 'kcal').replace(/\bk[ ]?[jJ1]\b/g, 'kJ')
const val = (s: string) => parseFloat(s.replace(',', '.'))
/** Reihenfolge der Spalten aus der Kopfzeile */
function heads(t: string): Omit<Col, 'n' | 'kj'>[] {
  const o: { i: number; c: Omit<Col, 'n' | 'kj'> }[] = []; for (const m of t.matchAll(/100\s*(g|9|ml|m1)\b/gi)) o.push({ i: m.index, c: { per: /m/i.test(m[1]) ? '100ml' : '100g', g: 100 } })
  const p = /portion|serving|st[üu]ck|riegel|scheibe|becher|glas\b|flasche/i.exec(t); if (p) { const rest = t.slice(p.index, p.index + 48).replace(/100\s*(g|ml)/gi, ''); const g = /(\d{1,4}(?:[.,]\d+)?)\s*(g|ml)\b/i.exec(rest); o.push({ i: p.index, c: { per: 'portion', g: g ? val(g[1]) : null } }) }
  return o.sort((a, b) => a.i - b.i).map(x => x.c)
}
export function readLabel(lines: string[]): LabelRead {
  const L = lines.map(clean); const hl = L.filter(l => /100\s*(g|9|ml|m1)\b|portion|serving/i.test(l) && !/kcal|kJ/.test(l)); let cols = heads(hl.join(' ')); if (!cols.length) cols = heads(L.join(' ').slice(0, 400)); if (!cols.length) cols = [{ per: '100g', g: 100 }]
  cols = cols.filter((c, i) => cols.findIndex(x => x.per === c.per) === i); const out: Col[] = cols.map(c => ({ ...c, n: { ...NONE }, kj: null })); const unsure = new Set<NKey>()
  const text = L.join('\n'); const kc = [...text.matchAll(/(\d{1,4}(?:[.,]\d)?)\s*kcal/g)].map(m => val(m[1])); const kj = [...text.matchAll(/(\d{1,5}(?:[.,]\d)?)\s*kJ/g)].map(m => val(m[1])); out.forEach((c, i) => { c.n.kcal = kc[i] ?? null; c.kj = kj[i] ?? null })
  L.forEach((l, k) => {
    const hit = ROWS.find(([, r]) => r.test(l)); if (!hit || /kcal|kJ/.test(l) && hit[0] !== 'f') return; const key = hit[0]; const tail = l.slice(l.search(hit[1])); const nums = (s: string) => [...s.matchAll(/([<≤]?)\s*(\d{1,3}(?:[.,]\d{1,3})?)\s*(g|9\b|%|mg)?/g)].filter(m => m[3] !== '%'); let m = nums(tail); if (!m.length && L[k + 1] && !ROWS.some(([, r]) => r.test(L[k + 1]))) m = nums(L[k + 1])
    m.slice(0, out.length).forEach((x, i) => { if (out[i].n[key] != null) return; let v = val(x[2]); const main = i === Math.max(0, out.findIndex(c => c.per !== 'portion')); let bad = !!x[1]
      // „6,7 g“ wird gern als „6,79“ gelesen
      if (!x[3] && /[.,]\d9$/.test(x[2])) { v = val(x[2].slice(0, -1)); bad = true } if (x[3] === 'mg') v /= 1000; if (v > 100 && out[i].per !== 'portion') { bad = true; return void unsure.add(key) } out[i].n[key] = Math.round(v * 100) / 100; if (bad && main) unsure.add(key) })
  })
  const a = out.find(c => c.per !== 'portion') ?? out[0]; const n = a.n; if (n.kcal == null && a.kj != null) { n.kcal = Math.round(a.kj / 4.184); unsure.add('kcal') } if (n.kcal != null && a.kj != null && Math.abs(a.kj / 4.184 - n.kcal) > Math.max(6, n.kcal * 0.05)) unsure.add('kcal')
  if (n.sug != null && n.c != null && n.sug > n.c + 0.1) { unsure.add('sug'); unsure.add('c') } if (n.sat != null && n.f != null && n.sat > n.f + 0.1) { unsure.add('sat'); unsure.add('f') }
  if (n.kcal != null && n.p != null && n.c != null && n.f != null) { const e = n.p * 4 + n.c * 4 + n.f * 9 + (n.fib ?? 0) * 2; if (Math.abs(e - n.kcal) > Math.max(20, n.kcal * 0.15)) for (const k of ['kcal', 'p', 'c', 'f'] as const) unsure.add(k) }
  return { cols: out, unsure, found: Object.values(n).filter(v => v != null).length }
}
/** Auf 100 g oder 100 ml umrechnen, wenn nur die Portion angegeben ist */
export const per100 = (c: Col, g: number | null): Nut | null => { if (c.per !== 'portion') return c.n; const w = g ?? c.g; if (!w) return null; return Object.fromEntries(Object.entries(c.n).map(([k, v]) => [k, v == null ? null : Math.round((v / w) * 1e4) / 100])) as unknown as Nut }
