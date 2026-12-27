import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { active } from '../lib/active'
import { AUTH, db } from '../lib/db'
import { cmp, loadNews, setRead } from '../lib/news'
import { asks, pad } from './store'

const NewsSheet = lazy(() => import('./news').then(m => ({ default: m.NewsSheet })))
/** Gesetzt, solange die Ersteinrichtung läuft. Wer RØK gerade erst kennenlernt, bekommt keine Neuerungen vorgestellt. */
export const firstRun = { now: false }
const DEMO = import.meta.env.VITE_DEMO === '1'
const wait = (ms: number) => new Promise(ok => setTimeout(ok, ms))

/** Entscheidet beim Öffnen der App, ob „Was ist neu?“ erscheint. Läuft ein Training oder ist etwas anderes offen, wartet es bis zum nächsten Öffnen. */
export function NewsHost({ path }: { path: string }) {
  const [after, setAfter] = useState<string | null>(null); const at = useRef(path); at.current = path; const busy = useRef(false)
  useEffect(() => {
    if (DEMO) return
    let on = true
    const look = async () => {
      if (busy.current || document.hidden) return; busy.current = true
      try {
        if (firstRun.now) { firstRun.now = false; return await setRead() }
        const start = Date.now(); if (cmp(__APP_VERSION__, (await loadNews()).shown) <= 0) return
        // Mit Konto kurz auf den Abgleich warten, damit eine auf einem anderen Gerät gesehene Version nicht noch einmal erscheint
        let acc = false; try { acc = !!localStorage.getItem(AUTH) } catch { /* gesperrt */ }
        await wait(900); if (acc && navigator.onLine) for (let i = 0; i < 12 && start - (((await db.meta.get('lastSync'))?.value as number | undefined) ?? 0) > 15 * 60e3; i++) await wait(500)
        const m = await loadNews(); if (!on || cmp(__APP_VERSION__, m.shown) <= 0) return
        const typing = document.activeElement?.matches('input, textarea, select'); const other = document.querySelector('.sheet, [role="dialog"], [data-testid="letter"]')
        if (active.get() || /^\/(session|rueckblick|log)/.test(at.current) || asks.get() || pad.get() || typing || other) return
        setAfter(m.shown)
      } finally { busy.current = false }
    }
    void look(); const f = () => { if (!document.hidden) void look() }; document.addEventListener('visibilitychange', f)
    return () => { on = false; document.removeEventListener('visibilitychange', f) }
  }, [])
  return after ? <Suspense fallback={null}><NewsSheet after={after} onClose={() => setAfter(null)} /></Suspense> : null
}
