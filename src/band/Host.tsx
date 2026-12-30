import { useEffect, useState } from 'react'
import { useData } from '../lib/data'
import { useStore } from '../ui/store'
import { band, disconnect, loadBand, matchFree, reconnect, sendToday, setData, watch } from './store'
import { useDay } from './Today'

/** Läuft nur bei eingeschalteter Erweiterung. Hält das Armband auf dem Stand des Trainings. */
export default function BandHost() {
  const d = useData(); setData(d); const [ok, setOk] = useState(false); const n = d.sessions.length
  useEffect(() => { void loadBand().then(() => setOk(true)); const stop = watch(); return () => { stop(); if (band.get().phase !== 'off') disconnect() } }, [])
  useEffect(() => { if (ok) void matchFree() }, [ok, n])
  useEffect(() => { if (!ok) return; const f = () => { if (!document.hidden) void reconnect() }; const t = setTimeout(f, 1500); document.addEventListener('visibilitychange', f); return () => { clearTimeout(t); document.removeEventListener('visibilitychange', f) } }, [ok])
  const on = useStore(band).phase === 'on'; return on ? <Send /> : null
}
/** Erholung und Belastung fürs Zifferblatt „Heute“ */
function Send() { const { x } = useDay(); const a = x.ready.score; const b = x.strain.score; useEffect(() => { const t = setTimeout(() => sendToday(a, b), 900); return () => clearTimeout(t) }, [a, b, x.day]); return null }
