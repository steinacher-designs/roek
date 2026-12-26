import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { current, decide, missing, NAME, type Cat, type Entry, type Picks } from '../lib/consent'
import { HEALTH_YES, INFO } from '../data/consents'
import { Btn, Rows, Sheet } from '../ui/kit'
import { Wordmark } from '../ui/brand'
import { Choice, clearHealth, Facts } from '../ui/consent'

const Policy = lazy(() => import('./Policy'))
/** Einmalige Frage nach allem, wofür noch keine Entscheidung vorliegt. Erscheint in der Einrichtung und bei bestehenden Nutzern nach einem Update. */
export default function Consent({ onDone, onBack }: { onDone: () => void; onBack?: () => void }) {
  const [cats] = useState(missing); const [known] = useState(() => Object.keys(current()).filter(c => !cats.includes(c as Cat)) as Cat[]); const [again] = useState(() => cats.some(c => current()[c])); const [step, setStep] = useState<'ask' | 'pick' | 'health'>('ask'); const [p, setP] = useState<Picks>({}); const [how, setHow] = useState<Entry['how']>('own'); const [from, setFrom] = useState<'ask' | 'pick'>('ask'); const [doc, setDoc] = useState(false); const busy = useRef(false); const top = useRef<HTMLHeadingElement>(null)
  useEffect(() => { scrollTo(0, 0); top.current?.focus({ preventScroll: true }) }, [step])
  const save = async (x: Picks, h: Entry['how']) => { if (busy.current) return; busy.current = true; await decide(Object.fromEntries(cats.map(c => [c, !!x[c]])) as Picks, h); if (cats.includes('health') && !x.health) await clearHealth(); onDone() }
  const next = (x: Picks, h: Entry['how']) => { if (x.health) { setP(x); setHow(h); setFrom(step === 'pick' ? 'pick' : 'ask'); setStep('health') } else void save(x, h) }
  const each = (v: boolean) => Object.fromEntries(cats.map(c => [c, v])) as Picks
  return <main className="page !pb-10" style={{ paddingTop: 'calc(var(--safe-t) + 26px)' }}><div key={step} className="min-h-[calc(100dvh-var(--safe-t)-90px)] flex flex-col" style={{ animation: 'page .3s var(--ease)' }}>
    {step === 'ask' && <><Wordmark height={20} /><h1 ref={top} tabIndex={-1} className="text-[37px] leading-[1.06] font-medium tracking-[-.045em] mt-9 outline-none">Deine Daten.<br />Deine Entscheidung.</h1><p className="text-[17px] text-[var(--ink-2)] mt-4 leading-relaxed">{again ? 'Der Zweck hat sich geändert. Deshalb gilt deine frühere Antwort hier nicht mehr.' : 'Dein Trainingstagebuch funktioniert immer, auf diesem Gerät und ohne Konto. Alles hier ist freiwillig und jederzeit änderbar.'}</p>
      <Rows className="mt-7">{cats.map(c => <Line key={c} c={c} />)}</Rows>
      {!!known.length && <p className="sub mt-3 px-1 leading-relaxed">Schon entschieden und unverändert: {known.map(c => NAME[c]).join(', ')}.</p>}
      <p className="sub mt-3 px-1 leading-relaxed">Eine Zustimmung schaltet keine Erweiterung ein. <button className="underline underline-offset-4 decoration-white/30 min-h-[28px]" onClick={() => setDoc(true)}>Datenschutzerklärung</button></p>
      <div className="mt-auto pt-7 grid gap-2"><Btn kind="soft" onClick={() => next(each(true), 'all')}>Alle erlauben</Btn><Btn kind="soft" onClick={() => next(each(false), 'min')}>Nur notwendige Daten</Btn><Btn kind="soft" onClick={() => setStep('pick')}>Individuell auswählen</Btn>{onBack && <button className="link min-h-[44px] mx-auto" onClick={onBack}>Zurück</button>}</div></>}
    {step === 'pick' && <><h1 ref={top} tabIndex={-1} className="h1 outline-none">Individuell auswählen</h1><p className="text-[var(--ink-2)] mt-2 leading-relaxed">Alles ist ausgeschaltet. Tippe auf einen Namen, um mehr zu erfahren.</p><Rows className="mt-6">{cats.map(c => <Choice key={c} c={c} on={!!p[c]} set={v => setP({ ...p, [c]: v })} />)}</Rows>
      <div className="mt-auto pt-7 grid grid-cols-2 gap-2"><Btn kind="soft" onClick={() => setStep('ask')}>Zurück</Btn><Btn kind="soft" onClick={() => next(p, 'own')}>Auswahl speichern</Btn></div></>}
    {step === 'health' && <><h1 ref={top} tabIndex={-1} className="h1 outline-none">Gesundheitsdaten</h1><p className="text-[var(--ink-2)] mt-2 leading-relaxed">Sie sind besonders geschützt. Deshalb fragt RØK hier noch einmal eigens.</p><p className="text-[18px] leading-relaxed mt-6">{HEALTH_YES}</p><div className="glass px-[18px] py-4 mt-6"><Facts c="health" /></div>
      <div className="mt-auto pt-7 grid gap-2"><Btn kind="soft" onClick={() => void save(p, how)}>Ja, ausdrücklich einwilligen</Btn><Btn kind="soft" onClick={() => void save({ ...p, health: false }, 'own')}>Nein, ohne Gesundheitsdaten</Btn><button className="link min-h-[44px] mx-auto" onClick={() => setStep(from)}>Zurück</button></div></>}
  </div>{doc && <Sheet tall title="Datenschutzerklärung" onClose={() => setDoc(false)}><Suspense fallback={null}><Policy /></Suspense></Sheet>}</main>
}
function Line({ c }: { c: Cat }) { const [open, setOpen] = useState(false); return <><button className="row press" onClick={() => setOpen(true)}><span className="flex-1 min-w-0"><span className="block leading-snug">{NAME[c]}</span><span className="sub block">{INFO[c].short}</span></span><span className="sub">Details</span></button>{open && <Sheet title={NAME[c]} onClose={() => setOpen(false)}><Facts c={c} /></Sheet>}</> }
