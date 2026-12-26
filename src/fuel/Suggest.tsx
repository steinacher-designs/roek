import { useCallback, useEffect, useMemo, useState } from 'react'
import { Heart, Minus, Plus, RefreshCw } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { dayKey, num } from '../lib/format'
import { Btn, Chips, Sheet } from '../ui/kit'
import { go, toast } from '../ui/store'
import { gr, kcal, mealNow, mealsOn, slotOf, sum, total } from './core'
import { suggest, type Suggestion } from './planner'
import { allowed, amountText, type Recipe } from './recipes'
import { addEntries, goalFor, keysOf, markShown, recipeEntry, shownList, toggleFav, useDay, useFuel, usePantry, useRecipes } from './store'
import { Pic } from './pic'

export type Mode = '5' | '15' | 'cold' | 'any'
/** Drei Vorschläge zum Rest des Tages, mit Gedächtnis gegen Wiederholungen */
export function useSuggest(day: string, o: { mode: Mode; post?: boolean; slot?: 'F' | 'M' | 'A' | 'S' | null; n?: number; hold?: boolean }) {
  const { d, cfg } = useFuel(); const { log, ready } = useDay(day); const R = useRecipes(); const pantry = usePantry(); const [seed, setSeed] = useState(() => Date.now() % 1e6); const [list, setList] = useState<Suggestion[] | null>(null)
  const recent = useLiveQuery(() => db.foodlog.orderBy('day').reverse().limit(60).toArray(), []); const goal = goalFor(cfg, day, d); const s = useMemo(() => sum(log.filter(e => e.kind !== 'free').map(total)).n, [log]); const left = useMemo(() => ({ kcal: goal.kcal == null ? null : goal.kcal - (s.kcal ?? 0), p: goal.p == null ? null : goal.p - (s.p ?? 0) }), [goal.kcal, goal.p, s])
  const opts = useCallback((shown: string[], sd: number) => ({ left, slot: o.slot ?? null, pool: R.all.filter(r => allowed(r, cfg.prefs, cfg.hide)), prefs: cfg.prefs, fav: cfg.fav, pantry: keysOf(pantry), opened: keysOf(pantry?.filter(p => p.opened)), prices: cfg.prices, maxMin: o.mode === '5' ? 5 : o.mode === '15' ? 15 : cfg.prefs.maxMin, nocook: o.mode === 'cold', post: o.post, shown, eaten: (recent ?? []).map(e => e.ref).filter(Boolean) as string[], seed: sd, n: o.n ?? 3 }), [left, R.all, cfg, pantry, recent, o.mode, o.post, o.slot, o.n])
  const go1 = ready && R.ready && !!pantry && !!recent
  useEffect(() => { if (!go1 || o.hold) return; let on = true; void shownList().then(sh => { if (!on) return; const l = suggest(opts(sh, seed)); setList(l); void markShown(l.map(x => x.r.id)) }); return () => { on = false } }, [go1, o.mode, o.slot, seed, o.hold]) // eslint-disable-line react-hooks/exhaustive-deps
  const other = async (i: number) => { const sh = await shownList(); const now = (list ?? []).map(x => x.r.id); const l = suggest({ ...opts([...now, ...sh], Math.floor(Math.random() * 1e6)), n: 8 }).filter(x => !now.includes(x.r.id)); if (!l[0]) return toast('Mehr passt gerade nicht zu deinen Vorgaben'); setList(list!.map((x, k) => (k === i ? l[0] : x))); void markShown([l[0].r.id]) }
  return { cfg, list, other, again: () => setSeed(x => x + 7919), left, goal }
}
/** Ein Vorschlag: aufklappbar mit Zutaten, Portion und Eintragen */
export function SuggestCard({ s, day, meal, fav, other, done }: { s: Suggestion; day: string; meal: string; fav: boolean; other?: () => void; done?: () => void }) {
  const [p, setP] = useState(s.portions); const [open, setOpen] = useState(false); const r = s.r; const n = (k: 'kcal' | 'p' | 'c' | 'f') => (r.n[k] == null ? null : r.n[k]! * p); const eat = async () => { const b = await addEntries([recipeEntry(r, day, meal, p, false)]); toast(`${r.name} eingetragen`, b); done?.() }
  return <div className="glass overflow-hidden"><button className="press w-full text-left flex gap-3.5 p-2.5 items-center" aria-expanded={open} onClick={() => setOpen(!open)}><Pic r={r} small className="w-[84px] h-[84px] rounded-[18px] shrink-0" /><span className="flex-1 min-w-0"><span className="block text-[16.5px] font-medium leading-tight tracking-[-.015em]">{r.name}</span><span className="block sub mt-1.5">{timeText(r)}, {kcal(n('kcal'))} kcal, {gr(n('p'))} g Protein</span>{s.have > 0 && <span className="block sub text-[var(--sand-ink)]">{s.have} von {s.of} Zutaten zu Hause</span>}</span></button>
    <div className={`expand ${open ? 'open' : ''}`} inert={!open}><div><div className="px-[18px] pb-4"><p className="text-[15px] leading-relaxed">{r.ings.map(i => `${amountText(i, p / r.portions)} ${i.name}`.trim()).join(', ')}</p>{r.swap && <p className="sub mt-2 leading-relaxed">Austauschen: {r.swap}</p>}
      <div className="flex items-center justify-between mt-4"><Portion v={p} set={setP} /><div className="flex gap-1.5"><button className="pill press" aria-pressed={fav} aria-label={fav ? 'Nicht mehr merken' : 'Merken'} onClick={() => void toggleFav(r.id)}><Heart size={18} strokeWidth={1.6} fill={fav ? 'var(--accent)' : 'none'} color={fav ? 'var(--accent)' : 'currentColor'} /></button>{other && <button className="pill press" aria-label="Neues Rezept vorschlagen" onClick={other}><RefreshCw size={17} strokeWidth={1.6} /></button>}</div></div>
      <div className="grid grid-cols-[auto_1fr] gap-2 mt-4"><Btn sm kind="soft" onClick={() => go(`/fuel/rezept/${r.id}`)}>Rezept</Btn><Btn sm onClick={() => void eat()}>Als gegessen eintragen</Btn></div></div></div></div></div>
}
export const timeText = (r: Recipe) => `${r.min || '–'} min${r.wait ? r.wait >= 60 ? ` und ${Math.round(r.wait / 60)} h Wartezeit` : ` und ${r.wait} min Wartezeit` : ''}`
export const Portion = ({ v, set, step = 0.25, label = 'Portion' }: { v: number; set: (v: number) => void; step?: number; label?: string }) => <div className="flex items-center gap-1" role="group" aria-label="Portionen"><button className="press w-10 h-10 grid place-items-center rounded-full bg-white/[.07]" aria-label="Weniger" disabled={v <= step} onClick={() => set(Math.max(step, Math.round((v - step) * 100) / 100))}><Minus size={16} strokeWidth={1.8} /></button><span className="min-w-[92px] text-center text-[15px]" aria-live="polite">{num(v)} {v === 1 ? label : `${label}en`}</span><button className="press w-10 h-10 grid place-items-center rounded-full bg-white/[.07]" aria-label="Mehr" onClick={() => set(Math.round((v + step) * 100) / 100)}><Plus size={16} strokeWidth={1.8} /></button></div>
export function StillEat({ day, onClose }: { day: string; onClose: () => void }) {
  const { cfg } = useFuel(); const m0 = mealNow(cfg)!; const [meal, setMeal] = useState(m0.id); const m = cfg.meals.find(x => x.id === meal) ?? m0; const [mode, setMode] = useState<Mode>('any'); const S = useSuggest(day, { mode, slot: slotOf(m), n: 4 }); const { left } = S
  const text = left.kcal == null ? 'Du hast kein Energieziel. Hier sind Ideen, die zu dir passen.' : left.kcal >= 60 ? `Noch ${kcal(left.kcal)} kcal${left.p != null && left.p > 2 ? ` und ${gr(left.p)} g Protein` : ''} bis zu deinem Ziel.` : 'Dein Energieziel ist erreicht. Wenn du Hunger hast, iss ganz normal weiter.'
  return <Sheet tall title="Was kann ich noch essen?" sub={text} onClose={onClose}><Chips label="Mahlzeit" value={meal} set={setMeal} options={mealsOn(cfg).map(x => [x.id, x.name] as [string, string])} /><div className="mt-2"><Chips label="Zeit" value={mode} set={setMode} options={[['any', 'Egal wie lang'], ['15', '15 Minuten'], ['5', '5 Minuten'], ['cold', 'Ohne Kochen']]} /></div>
    <div className="grid gap-2.5 mt-4">{S.list?.map((s, i) => <SuggestCard key={s.r.id} s={s} day={day > dayKey() ? day : dayKey()} meal={meal} fav={cfg.fav.includes(s.r.id)} other={() => void S.other(i)} done={onClose} />)}{S.list && !S.list.length && <p className="sub px-1 py-6 leading-relaxed">Zu deinen Vorgaben passt hier kein Rezept. Du kannst sie unter FUEL, Einstellungen, Vorlieben ändern.</p>}</div>{!!S.list?.length && <Btn sm kind="soft" className="w-full mt-3" onClick={S.again}>Andere zeigen</Btn>}</Sheet>
}
