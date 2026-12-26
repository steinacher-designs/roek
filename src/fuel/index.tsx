import { useEffect } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { dayKey } from '../lib/format'
import { fuelReady } from '../lib/cloud'
import { Empty, Header, Page, Seg } from '../ui/kit'
import { go } from '../ui/store'
import { DayView } from './Day'
import { RecipeEdit, RecipeList, RecipeView } from './Recipes'
import { PlanView } from './Plan'
import { CookView, Pantry, ShopView } from './Shop'
import Stats from './Stats'
import { FuelSettings, Goals, Meals, Prefs, Welcome } from './Setup'
import { fuelOn, useFuel } from './store'
import { keepFuel } from './foods'
import { LIB } from './recipes'

/** Alle Seiten von RØK FUEL. Wird erst geladen, wenn die Erweiterung eingeschaltet ist. */
export default function Fuel({ page, id, x }: { page: string; id: string; x: string }) {
  const { d, cfg } = useFuel(); const on = fuelOn(d.settings); const p = cfg.parts; const ready = on && !!cfg.at && Object.values(p).some(Boolean); const food = p.recipes || p.plan || p.after; useEffect(() => { if (ready) void keepFuel(food ? [...new Set(LIB.map(r => `${r.img}-s`))] : []) }, [ready, food])
  if (page === 'einstellungen' || !on) return <FuelSettings />; if (!ready && page !== 'ziele' && page !== 'vorlieben') return <Welcome />
  if (page === 'ziele') return <Goals />; if (page === 'vorlieben') return <Prefs />; if (page === 'mahlzeiten') return <Meals />; if (page === 'statistik') return <Stats />; if (page === 'vorrat') return <Pantry />; if (page === 'rezept') return id === 'neu' || x === 'bearbeiten' ? <RecipeEdit key={id} id={id} /> : <RecipeView key={id} id={id} />
  const tabs = ([['', 'Tag', p.diary], ['rezepte', 'Rezepte', p.recipes || p.plan || p.after], ['plan', 'Plan', p.plan], ['einkauf', 'Einkauf', p.shop], ['kochen', 'Gemeinsam', p.duo && fuelReady()]] as [string, string, boolean][]).filter(t => t[2]); const want = page === 'tag' ? '' : page; const cur = tabs.find(t => t[0] === want)?.[0] ?? (page === 'tag' ? 'tag' : tabs[0]?.[0])
  const long = tabs.length > 4
  return <Page docked><Header title="FUEL" right={<button className="pill press" aria-label="Einstellungen von FUEL" onClick={() => go('/fuel/einstellungen')}><SlidersHorizontal size={18} strokeWidth={1.6} /></button>} />
    {tabs.length > 1 && <div className={`mb-4 ${long ? '[&_button]:!text-[12.5px]' : ''}`}><Seg label="Bereich" value={cur ?? ''} set={v => go(v ? `/fuel/${v}` : '/fuel', true)} options={tabs.map(t => [t[0], t[1]] as [string, string])} /></div>}
    {cur === '' || cur === 'tag' ? <DayView day={/^\d{4}-\d\d-\d\d$/.test(id) ? id : dayKey()} /> : cur === 'rezepte' ? <RecipeList first={id} /> : cur === 'plan' ? <PlanView /> : cur === 'einkauf' ? <ShopView /> : cur === 'kochen' ? <CookView /> : <Empty title="Hier ist nichts eingeschaltet" />}</Page>
}
