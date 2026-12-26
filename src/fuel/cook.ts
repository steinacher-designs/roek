import type { Settings } from '../lib/types'
import { db } from '../lib/db'
import { rpc, social } from '../lib/social'
import { store } from '../lib/signal'
import { explain, fuelReady } from '../lib/cloud'
import { flag } from '../lib/remote'
import { toast } from '../ui/store'
import { part } from './store'

/* Gemeinsam kochen. Geteilt werden nur Gerichte, Einkaufsliste und eine selbst mitgeteilte Portion. */
export interface Dish { id: string; day: string | null; recipe: string; name: string; by: 'me' | 'you'; mine: number | null; theirs: number | null }
export interface CookItem { id: string; name: string; key: string | null; g: number | null; per: 'g' | 'ml'; aisle: string; done: boolean; by: 'me' | 'you' }
export interface Cook { dishes: Dish[]; items: CookItem[] }
export const cook = store<Cook | null>(null); export const cookErr = store('')
export const cookOn = (s: Settings) => part(s, 'duo') && fuelReady() && s.ext.duo && flag('duo')
const K = 'fuel:cook'
export async function cookDo(s: Settings, p: Record<string, unknown> = { a: 'get' }): Promise<boolean> {
  if (!cook.get()) { const c = (await db.meta.get(K))?.value as Cook | undefined; if (c) cook.set(c) }
  try { const r = await rpc<Cook>(s, 'social_cook', { p }); cook.set(r); cookErr.set(''); await db.meta.put({ id: K, value: r }); return true } catch (e) { cookErr.set(navigator.onLine ? explain(e) : 'Kein Internet. Du siehst den letzten Stand.'); if (p.a !== 'get') toast(cookErr.get()); return false }
}
export const sendDish = async (s: Settings, o: { recipe: string; name: string; day: string | null; portion?: number | null }) => { if (await cookDo(s, { a: 'dish', ...o })) toast(`An ${social.get()?.duo?.other.name || 'deinen Partner'} geschickt`) }
