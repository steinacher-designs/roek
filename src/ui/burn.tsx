import { useState } from 'react'
import type { Session } from '../lib/types'
import { useData } from '../lib/data'
import { db } from '../lib/db'
import { comparable } from '../lib/stats'
import { activityBurn, energyCfg, personOf, round, SRC, strengthBurn } from '../lib/energy'
import { num } from '../lib/format'
import { elapsed } from '../lib/calc'
import { flag } from '../lib/remote'
import { go, useNow } from './store'
import { Btn, NumRow, Row, Rows, Sheet } from './kit'

const on = (d: ReturnType<typeof useData>) => energyCfg(d.settings).on && flag('energy')
/** Laufende Schätzung im Training. Erst ab zwei Minuten, vorher wäre sie nur Rauschen. */
export function LiveBurn({ s, prefix = '' }: { s: Session; prefix?: string }) {
  const now = useNow(); const d = useData(); if (!on(d) || !energyCfg(d.settings).live) return null; const t = elapsed(s, now); if (t < 120) return null; const p = personOf(d.settings, d.body, d.bodyWeight)
  const b = s.sport === 'strength' ? strengthBurn({ ...s, watch: null }, p, now) : activityBurn({ sport: s.sport, name: s.name, duration: t, source: 'live' } as never, p); return b ? <span data-testid="live-burn">{prefix}{num(round(b.kcal), 0)} kcal</span> : null
}
/** Verbrauch einer gespeicherten Einheit mit Vergleich und Korrektur */
export function SessionBurn({ s, all }: { s: Session; all: Session[] }) {
  const d = useData(); const [open, setOpen] = useState(false); if (!on(d)) return null; const p = personOf(d.settings, d.body, d.bodyWeight); const of = (x: Session) => x.energy ?? strengthBurn(x, p); const b = of(s); const prev = comparable(s, all); const pb = prev && of(prev); const last = all.filter(x => x.id !== s.id && x.startedAt < s.startedAt && x.name === s.name).sort((a, c) => c.startedAt - a.startedAt).slice(0, 5).map(of).filter(x => !!x); const avg = last.length >= 2 ? last.reduce((n, x) => n + x!.kcal, 0) / last.length : null
  if (!b) return p.kg ? null : <Rows className="mt-6"><Row label="Kalorien" sub="Dafür fehlt dein Körpergewicht" chevron onClick={() => go('/einstellungen/person')} /></Rows>
  const dif = pb ? b.kcal - pb.kcal : 0; const sub = avg != null ? `Im Schnitt der letzten ${last.length}: ${num(round(avg), 0)} kcal` : pb && Math.abs(dif) >= 15 ? `${num(round(Math.abs(dif)), 0)} kcal ${dif > 0 ? 'mehr' : 'weniger'} als beim letzten Mal` : SRC[b.src]
  const set = async (kcal: number | null) => { await db.sessions.update(s.id, { energy: kcal ? { kcal, src: 'own' } : strengthBurn({ ...s, energy: null }, p) }) }
  return <><Rows className="mt-6"><Row label="Aktive Kalorien" sub={sub} value={<span className="text-[17px] text-[var(--ink)]" data-testid="session-burn">{num(b.src === 'own' ? b.kcal : round(b.kcal), 0)} kcal</span>} chevron onClick={() => setOpen(true)} /></Rows>
    {open && <Sheet title="Aktive Kalorien" sub={SRC[b.src]} onClose={() => setOpen(false)}><p className="leading-relaxed text-[var(--ink-2)]">{b.src === 'own' ? 'Du hast diesen Wert selbst eingetragen.' : b.src === 'watch' ? 'Der Wert stammt von deiner Uhr.' : `Gerechnet wird mit ${num(s.bodyWeight ?? p.kg!, 1)} kg, der Trainingszeit und wie dicht deine Sätze liegen${b.src === 'hr' ? ', dazu dein Puls' : ''}. Der wahre Wert kann um ein Viertel abweichen.`}</p><Rows className="mt-4"><NumRow label="Selbst eintragen" unit="kcal" mode="int" step={10} value={b.src === 'own' ? b.kcal : null} set={v => void set(v)} /></Rows>{b.src === 'own' && <Btn kind="soft" className="w-full mt-3" onClick={() => void set(null).then(() => setOpen(false))}>Wieder schätzen</Btn>}</Sheet>}</>
}
