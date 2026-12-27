import { useEffect, useRef } from 'react'
import { useData } from '../lib/data'
import { useActive } from '../lib/active'
import { db } from '../lib/db'
import { studioNews, toasts, useStore } from '../ui/store'
import { cfgOf } from './model'
import { net, refresh, tell } from './net'
import { hush, loadQuiet, quiet, shown } from './live'
import { socialOn, tune } from './store'

/** Läuft nur bei eingeschaltetem Studio: Phasen anpassen und, wenn freigegeben, Beginn und Ende melden */
export default function Host() {
  const d = useData(); const a = useActive(); const soc = socialOn(d.settings); const act = soc && cfgOf(d.settings.studio).activity !== 'off'; const last = useRef<string | null>(null); const live = useRef(a?.id ?? null); live.current = a?.id ?? null
  const n = useStore(net); useEffect(() => { studioNews.set(soc && !!n && (n.invites.length > 0 || n.pings.some(p => !p.seen))); return () => studioNews.set(false) }, [n, soc])
  useEffect(() => { void loadQuiet() }, []); useEffect(() => { if (a) return; const t = setTimeout(() => void tune(d), 900); return () => clearTimeout(t) }, [d.sessions, d.activities, a?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!soc) return; const t = setTimeout(() => void refresh(d.settings), 4200); return () => clearTimeout(t) }, [soc]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!act) return; if (!a) { if (last.current) { last.current = null; void tell(d.settings, false) } return } if (last.current === a.id || quiet.get() === a.id) return; const id = a.id; const old = Date.now() - a.startedAt > 12e4
    // Erst nach ein paar Sekunden melden. So bleibt Zeit, die Einheit privat zu stellen.
    if (!old) toasts.set({ id: Date.now(), text: 'Andere sehen gleich, dass du trainierst', undo: () => hush(d.settings, id), label: 'Privat', top: true })
    const t = setTimeout(async () => { if (live.current !== id || quiet.get() === id) return; last.current = id; if (!old) { if (toasts.get()?.top) toasts.set(null) } await tell(d.settings, true, shown(a, await db.runs.toArray())) }, old ? 500 : 8000); return () => clearTimeout(t)
  }, [a?.id, act]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}
