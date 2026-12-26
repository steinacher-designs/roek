import type { FuelGoal, FuelMeal, FuelPrefs, Nut } from '../lib/types'
import { byTime, FLOOR, slotOf, sum } from './core'
import { cost, type Recipe } from './recipes'

/* Regelbasierter Planer. Läuft auf dem Gerät, ohne Server und ohne Zufallstexte. Gleicher Startwert ergibt denselben Plan. */
export interface Train { start: string; min: number; kind: 's' | 'e'; name?: string }
export interface Taken { meal: string; n: Nut; ref?: string | null }
export interface PlanDay { day: string; goal: FuelGoal; train: Train[]; meals: FuelMeal[]; taken: Taken[]; /** Freigehalten, etwa für ein Restaurant */ free: string[] }
export interface Pick { day: string; meal: string; r: Recipe; portions: number; time: string; /** Aus einem früheren Kochgang */ from?: string; role?: 'pre' | 'post' }
export interface DayReport { day: string; n: Nut; goal: FuelGoal; notes: string[] }
export interface PlanIn { days: PlanDay[]; pool: Recipe[]; prefs: FuelPrefs; fav: string[]; pantry?: Set<string>; opened?: Set<string>; prices?: Record<string, number>; prep?: boolean; useTrain?: boolean; seed?: number; /** Zuletzt gegessen oder geplant, wird seltener vorgeschlagen */ recent?: string[]; avoid?: string[] }

const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)); const at = (m: number) => { const x = Math.max(0, Math.min(1439, Math.round(m / 5) * 5)); return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}` }
export function rng(seed: number) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
export const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0 }

/** Rollen und Uhrzeiten rund ums Training. Verschiebt nichts von selbst, sondern schlägt eine Zeit vor. */
export function around(meals: FuelMeal[], train: Train[]): Map<string, { time: string; role?: 'pre' | 'post'; e: boolean }> {
  const out = new Map(meals.map(m => [m.id, { time: m.time, e: false } as { time: string; role?: 'pre' | 'post'; e: boolean }]))
  for (const t of [...train].sort((a, b) => mins(a.start) - mins(b.start))) {
    const s = mins(t.start); const end = s + t.min; const long = t.kind === 'e' && t.min >= 60
    for (const m of meals) { const o = out.get(m.id)!; const x = mins(o.time); if (m.id === 'pre') o.time = at(s - 60); else if (m.id === 'post') o.time = at(end + 30); else if (x > s - 60 && x < end + 20) o.time = at(x < s + t.min / 3 ? s - (m.main ? 120 : 60) : end + 40) }
    const l = meals.map(m => ({ m, x: mins(out.get(m.id)!.time) })); const before = l.filter(y => y.x < s && s - y.x <= 200).sort((a, b) => b.x - a.x)[0]; const after = l.filter(y => y.x >= end && y.x - end <= 240).sort((a, b) => a.x - b.x)[0]
    if (before) { const o = out.get(before.m.id)!; o.role ??= 'pre'; o.e ||= long } if (after) { const o = out.get(after.m.id)!; o.role = 'post'; o.e ||= long }
  }
  return out
}
const STEPS = [0.75, 1, 1.25, 1.5, 1.75, 2]
export function portionFor(r: Recipe, kcal: number | null, snack = false, max = 2): number {
  if (kcal == null || !r.n.kcal) return 1; const l = (snack ? [0.5, ...STEPS] : STEPS).filter(x => x <= max); return l.reduce((a, b) => (Math.abs(b * r.n.kcal! - kcal) < Math.abs(a * r.n.kcal! - kcal) ? b : a))
}
const WEIGHT: Record<string, number> = { F: 0.8, M: 1, A: 1, S: 0.35 }

/** Vorlieben, Zeit und Kosten als Abzug. Kleiner ist besser. */
export function taste(r: Recipe, o: Pick0): number {
  let s = 0; const p = o.prefs
  if (o.fav.includes(r.id)) s -= 0.25; if (p.like.length && r.ings.some(i => i.key && p.like.includes(i.key))) s -= 0.14; if (p.cuisines.length) s += r.cuisine && p.cuisines.includes(r.cuisine) ? -0.08 : 0.08
  if (o.pantry?.size) { const l = r.ings.filter(i => i.key && i.g != null); s -= (0.35 * l.filter(i => o.pantry!.has(i.key!)).length) / Math.max(1, l.length); if (o.opened?.size && l.some(i => o.opened!.has(i.key!))) s -= 0.12 }
  const c = p.budget ? cost(r, o.prices ?? {}).eur : null; if (c != null) { const per = p.budget! / Math.max(1, p.persons) / 7 / Math.max(2, p.perDay); s += Math.max(0, c / per - 1) * 0.3 }
  if (p.prep && r.tags.includes('P')) s -= 0.06
  return s
}
type Pick0 = Pick2 & { prefs: FuelPrefs; fav: string[]; prices?: Record<string, number> }
interface Pick2 { pantry?: Set<string>; opened?: Set<string> }
const roleCost = (r: Recipe, role?: 'pre' | 'post', e?: boolean) => {
  if (role === 'pre') return (r.tags.includes('V') ? -0.2 : 0) + Math.max(0, (r.n.f ?? 0) - 15) * 0.012 - (e ? Math.min(0.12, (r.n.c ?? 0) / 600) : 0)
  if (role === 'post') return (r.tags.includes('N') ? -0.2 : 0) - Math.min(0.12, (r.n.p ?? 0) / 300) - (e ? Math.min(0.12, (r.n.c ?? 0) / 600) : 0); return 0
}
export function makePlan(o: PlanIn): { picks: Pick[]; report: DayReport[]; eur: number | null } {
  const rnd = rng(o.seed ?? 1); const picks: Pick[] = []; const report: DayReport[] = []; const gap = [0, 2, 4, 7][o.prefs.variety]; const last = new Map<string, number>(); (o.recent ?? []).forEach(id => last.set(id, -2)); const carry: { r: Recipe; day: string; until: number }[] = []
  const pool = o.pool.map(r => ({ r, t: taste(r, o) }))
  o.days.forEach((D, di) => {
    const time = around(D.meals, o.useTrain ? D.train : []); const base = byTime(D.meals).sort((a, b) => Number(b.main) - Number(a.main)); const taken = new Set([...D.taken.map(t => t.meal), ...D.free]); const used = new Set(D.taken.map(t => t.ref).filter(Boolean) as string[])
    // Mahlzeitenzahl: Hauptmahlzeiten zuerst. Vor- und Nachtraining nur an Trainingstagen.
    const wanted = base.filter(m => (m.id !== 'pre' && m.id !== 'post') || (o.useTrain && D.train.length)).slice(0, Math.max(1, o.prefs.perDay)); const open = wanted.filter(m => !taken.has(m.id))
    const got = sum(D.taken.map(t => t.n)).n; const goal = D.goal.kcal == null ? null : Math.max(FLOOR, D.goal.kcal); const left = goal == null ? null : goal - (got.kcal ?? 0)
    // Auch nach einem reichhaltigen Tag bleiben normale Mahlzeiten übrig, nichts wird gestrichen oder verkleinert
    const w = (m: FuelMeal) => WEIGHT[slotOf(m)] * (time.get(m.id)?.role === 'post' && slotOf(m) !== 'S' ? 1.1 : 1); const W = open.reduce((n, m) => n + w(m), 0); const floor = open.reduce((n, m) => n + (m.main ? 400 : 120), 0); const target = left == null ? null : Math.max(left, floor)
    const day: Pick[] = []
    const cands = open.map(m => { const slot = slotOf(m); const t = time.get(m.id)!; const want = target == null ? null : (target * w(m)) / W; const lim = o.prefs.maxMin
      const fit = (x: { r: Recipe; t: number }) => { const p = portionFor(x.r, want, !m.main); const seen = last.get(x.r.id); const rep = seen != null && di - seen < gap ? 0.5 * (1 - (di - seen) / gap) + 0.15 : 0; const short = m.id === 'pre' ? (x.r.tags.includes('V') ? 0 : 0.6) : 0
        return { ...x, p, s: x.t + rep + short + roleCost(x.r, t.role, t.e) + (want && x.r.n.kcal ? Math.abs(p * x.r.n.kcal - want) / want : 0) * 0.6 + (p > 1.5 ? 0.12 : 0) + rnd() * 0.22 } }
      const l = pool.filter(x => x.r.slots.includes(slot) && !(o.avoid ?? []).includes(x.r.id) && (lim == null || x.r.min <= lim)).map(fit).sort((a, b) => a.s - b.s); return { m, slot, t, l, want } })
    const cur: ({ r: Recipe; p: number; s: number; from?: string } | null)[] = cands.map(c => {
      // Vorgekochtes zuerst verbrauchen
      if (o.prep && c.m.main && c.slot !== 'F') { const k = carry.findIndex(x => x.until >= di && x.r.slots.includes(c.slot) && !used.has(x.r.id)); if (k >= 0) { const x = carry.splice(k, 1)[0]; used.add(x.r.id); return { r: x.r, p: portionFor(x.r, c.want), s: 0, from: x.day } } }
      const x = c.l.find(y => !used.has(y.r.id)) ?? c.l[0]; if (!x) return null; used.add(x.r.id); return x
    })
    const G = { ...D.goal, kcal: target == null ? null : target }; const need = (k: 'p' | 'c' | 'f') => (D.goal[k] == null ? null : Math.max(0, D.goal[k]! - (got[k] ?? 0)))
    const N = { p: need('p'), c: need('c'), f: need('f') }
    const err = (l: typeof cur) => { let e = l.reduce((n, x) => n + (x?.s ?? 1) * 0.3, 0); const v = (k: 'kcal' | 'p' | 'c' | 'f') => l.reduce((n, x) => n + (x ? (x.r.n[k] ?? 0) * x.p : 0), 0)
      if (G.kcal) e += 6 * (v('kcal') / G.kcal - 1) ** 2; if (N.p) e += 3 * Math.min(0.02, Math.max(0, v('p') / N.p - 1) ** 2) + 5 * Math.max(0, 1 - v('p') / N.p) ** 2; if (N.c) e += 1.4 * (v('c') / N.c - 1) ** 2; if (N.f) e += 1.4 * (v('f') / N.f - 1) ** 2; return e }
    if (cur.some(Boolean)) { let best = err(cur); for (let it = 0; it < 420; it++) { const i = Math.floor(rnd() * cur.length); const old = cur[i]; if (!old) continue; let nx: typeof old
      if (old.from || rnd() < 0.35) { const l = cands[i].m.main ? STEPS : [0.5, ...STEPS]; nx = { ...old, p: l[Math.floor(rnd() * l.length)] } } else { const c = cands[i].l[Math.floor(rnd() ** 1.6 * Math.min(60, cands[i].l.length))]; if (!c || cur.some((x, k) => k !== i && x?.r.id === c.r.id)) continue; nx = c }
      cur[i] = nx; const e = err(cur); if (e < best) best = e; else cur[i] = old } }
    cur.forEach((x, i) => { const c = cands[i]; if (!x) return; last.set(x.r.id, di); day.push({ day: D.day, meal: c.m.id, r: x.r, portions: x.p, time: c.t.time, from: x.from, role: c.t.role })
      if (o.prep && !x.from && c.m.main && c.slot !== 'F' && x.r.tags.includes('P') && x.r.keepDays >= 2 && di + 1 < o.days.length) carry.push({ r: x.r, day: D.day, until: Math.min(di + x.r.keepDays - 1, di + 2) }) })
    picks.push(...day)
    const s = sum([...D.taken.map(t => t.n), ...day.map(x => ({ ...x.r.n, kcal: (x.r.n.kcal ?? 0) * x.portions, p: (x.r.n.p ?? 0) * x.portions, c: (x.r.n.c ?? 0) * x.portions, f: (x.r.n.f ?? 0) * x.portions, fib: (x.r.n.fib ?? 0) * x.portions, sug: (x.r.n.sug ?? 0) * x.portions, sat: (x.r.n.sat ?? 0) * x.portions, salt: (x.r.n.salt ?? 0) * x.portions }))]); const notes: string[] = []
    cur.forEach((x, i) => { if (!x) notes.push(`Für ${cands[i].m.name} passt kein Rezept zu deinen Vorgaben.`) })
    if (!D.free.length) notes.push(...deviations(s.n, D.goal)); else notes.push('Eine Mahlzeit ist freigehalten, ihre Werte sind offen.')
    report.push({ day: D.day, n: s.n, goal: D.goal, notes })
  })
  const cs = picks.map(x => { const c = cost(x.r, o.prices ?? {}).eur; return c == null ? null : c * (x.portions + o.prefs.persons - 1) }); return { picks, report, eur: cs.length && cs.every(c => c != null) ? cs.reduce<number>((a, b) => a + b!, 0) : null }
}
/** Abweichungen sachlich benennen, ab einem Zehntel bei Energie und einem Siebtel bei Makros */
export function deviations(n: Nut, g: FuelGoal): string[] {
  const o: string[] = []; const f = (k: 'kcal' | 'p' | 'c' | 'f', l: string, u: string, tol: number) => { const a = n[k]; const b = g[k]; if (a == null || !b) return; const d = a - b; if (Math.abs(d) / b > tol) o.push(`${l}: ${Math.round(Math.abs(d))} ${u} ${d > 0 ? 'über' : 'unter'} deinem Ziel`) }
  f('kcal', 'Energie', 'kcal', 0.1); f('p', 'Protein', 'g', 0.15); f('c', 'Kohlenhydrate', 'g', 0.2); f('f', 'Fett', 'g', 0.2); return o
}

/* ---------- Was kann ich noch essen? ---------- */
export interface Suggestion { r: Recipe; portions: number; n: Nut; have: number; of: number }
export interface Ask { left: { kcal: number | null; p: number | null }; slot: 'F' | 'M' | 'A' | 'S' | null; pool: Recipe[]; prefs: FuelPrefs; fav: string[]; pantry?: Set<string>; opened?: Set<string>; prices?: Record<string, number>; maxMin?: number | null; nocook?: boolean; post?: boolean; /** Zuletzt gezeigt, neuere zuerst */ shown?: string[]; eaten?: string[]; seed?: number; n?: number }
/** Passende Rezepte zum Rest des Tages. Ist das Ziel schon erreicht, bleiben es ganz normale Mahlzeiten. */
export function suggest(o: Ask): Suggestion[] {
  const rnd = rng(o.seed ?? 1); const snack = o.slot === 'S'; const want = o.left.kcal == null ? null : o.left.kcal < (snack ? 150 : 350) ? (snack ? 250 : 500) : Math.min(o.left.kcal, snack ? 400 : 720); const tight = o.left.kcal != null && o.left.kcal >= 150
  const l = o.pool.filter(r => (!o.slot || r.slots.includes(o.slot)) && (o.maxMin == null || r.min + r.wait <= o.maxMin) && (!o.nocook || (!r.own && !r.equip.length))).map(r => {
    const p = portionFor(r, want, true, 1.5); const k = (r.n.kcal ?? 0) * p; let s = taste(r, o) + rnd() * 0.3; if (want) s += (Math.abs(k - want) / want) * (tight ? 1 : 0.4)
    if (o.left.p != null && o.left.p > 5 && tight) s += Math.max(0, 1 - ((r.n.p ?? 0) * p) / Math.min(o.left.p, 45)) * 0.7; if (o.post) s += roleCost(r, 'post') * 1.6 + (r.tags.includes('Q') ? -0.15 : 0)
    const i = o.shown?.indexOf(r.id) ?? -1; if (i >= 0) s += 1.2 * (1 - i / Math.max(1, o.shown!.length)) + 0.2; if (o.eaten?.includes(r.id)) s += 0.6
    return { r, p, s }
  }).sort((a, b) => a.s - b.s)
  // Abwechslung: nicht dreimal dieselbe Küche und denselben Hauptbestandteil
  const out: typeof l = []; const heads = new Set<string>(); const head = (r: Recipe) => r.ings.filter(i => i.g != null).sort((a, b) => b.g! - a.g!)[0]?.key ?? r.id; for (const x of l) { if (out.length >= (o.n ?? 3)) break; const h = head(x.r); if (heads.has(h)) continue; heads.add(h); out.push(x) } for (const x of l) { if (out.length >= (o.n ?? 3)) break; if (!out.includes(x)) out.push(x) }
  return out.map(({ r, p }) => ({ r, portions: p, n: Object.fromEntries(Object.entries(r.n).map(([k, v]) => [k, v == null ? null : v * p])) as unknown as Nut, have: r.ings.filter(i => i.key && o.pantry?.has(i.key)).length, of: r.ings.filter(i => i.g != null).length }))
}
