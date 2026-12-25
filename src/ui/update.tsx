import { useEffect, useState } from 'react'
import { apply, up } from '../lib/update'
import { Btn } from './kit'
import { useLeave } from './motion'
import { asks, pad, toasts, useStore } from './store'

/** Kleiner Hinweis auf eine fertig geladene Version. Nie während eines Trainings oder einer Eingabe. */
export function UpdateHint({ quiet }: { quiet: boolean }) {
  const u = useStore(up); const a = useStore(pad); const b = useStore(asks); const c = useStore(toasts); const busy = !!a || !!b || !!c; const [typing, setTyping] = useState(false)
  useEffect(() => { const f = () => setTyping(!!document.activeElement?.matches('input:not([type=file]), textarea, select')); const late = () => setTimeout(f); addEventListener('focusin', f); addEventListener('focusout', late); return () => { removeEventListener('focusin', f); removeEventListener('focusout', late) } }, [])
  return u.state === 'ready' && !u.later && !quiet && !busy && !typing ? <Hint /> : null
}
function Hint() {
  const ref = useLeave<HTMLDivElement>({ opacity: 0, transform: 'translateY(8px)' }, 180, 38)
  return <div ref={ref} className="dock dock-glass rounded-[26px] px-5 pt-4 pb-3.5" role="status"><p>Eine neue Version ist verfügbar.</p><div className="flex gap-2 mt-3"><Btn sm className="flex-1" onClick={() => void apply()}>Jetzt aktualisieren</Btn><Btn sm kind="soft" onClick={() => up.set({ ...up.get(), later: true })}>Später</Btn></div></div>
}
