import { useEffect, useState } from 'react'
import { useData } from '../lib/data'
import { band, disconnect, loadBand, matchFree, reconnect, setData, watch } from './store'

/** Läuft nur bei eingeschalteter Erweiterung. Hält das Armband auf dem Stand des Trainings. */
export default function BandHost() {
  const d = useData(); setData(d); const [ok, setOk] = useState(false); const n = d.sessions.length
  useEffect(() => { void loadBand().then(() => setOk(true)); const stop = watch(); return () => { stop(); if (band.get().phase !== 'off') disconnect() } }, [])
  useEffect(() => { if (ok) void matchFree() }, [ok, n])
  useEffect(() => { if (!ok) return; const f = () => { if (!document.hidden) void reconnect() }; const t = setTimeout(f, 1500); document.addEventListener('visibilitychange', f); return () => { clearTimeout(t); document.removeEventListener('visibilitychange', f) } }, [ok])
  return null
}
