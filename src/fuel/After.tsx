import { useState } from 'react'
import { dayKey } from '../lib/format'
import { Btn, Chips, Section } from '../ui/kit'
import { part } from './store'
import { mealNow, slotOf } from './core'
import { SuggestCard, useSuggest, type Mode } from './Suggest'
import { useData } from '../lib/data'

/** Unter der Trainingszusammenfassung, nur wenn ausdrücklich eingeschaltet */
export default function After() { return part(useData().settings, 'after') ? <Body /> : null }
function Body() {
  const [mode, setMode] = useState<Mode>('any'); const day = dayKey(); const S = useSuggest(day, { mode, post: true, slot: null }); const { cfg, list } = S; const h = new Date().getHours(); const m = (cfg.meals.find(x => x.on && x.id === 'post')) ?? mealNow(cfg); const slot = m ? slotOf(m) : 'A'
  const text = h < 10 && slot === 'F' ? 'Passend zum Frühstück und zu deinem Tag.' : 'Drei Ideen, die zu dir und deinem Tag passen.'
  return <Section title="Was gibt’s zu essen?"><p className="sub px-0.5 -mt-1 mb-3">{text}</p><Chips label="Wie viel Zeit?" value={mode === 'any' ? null : mode} set={v => { if (v === 'any') { setMode('any'); S.again() } else setMode(v as Mode) }} options={[['5', 'Ich hab 5 Minuten'], ['15', 'Ich hab 15 Minuten'], ['cold', 'Ich will nicht kochen'], ['any', 'Überrasch mich']]} />
    <div className="grid gap-2.5 mt-3">{list?.map((s, i) => <SuggestCard key={s.r.id} s={s} day={day} meal={m?.id ?? 'ab'} fav={cfg.fav.includes(s.r.id)} other={() => void S.other(i)} />)}{list && !list.length && <div className="glass px-[18px] py-5"><p className="sub leading-relaxed">Dafür passt gerade kein Rezept zu deinen Vorgaben.</p><Btn sm kind="soft" className="mt-3" onClick={() => setMode('any')}>Ohne Zeitgrenze suchen</Btn></div>}</div></Section>
}
