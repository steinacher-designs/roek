import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Pause, Play } from 'lucide-react'
import { useData } from '../lib/data'
import { useActive } from '../lib/active'
import { act, fetchMedia, social, type Cond, type Note } from '../lib/social'
import { db } from '../lib/db'
import { clock, dateFull, kg, num, plural, unitFor } from '../lib/format'
import { Btn } from './kit'
import { reveal } from './plaque'
import { calm } from './motion'
import { asset, route, store, toast, useStore } from './store'

export const COND: Record<Cond['t'], string> = { weight: 'Gewicht bei einer Übung', reps: 'Wiederholungen bei einer Übung', record: 'Persönlicher Rekord', award: 'Eigenes Trainingsziel', goal: 'Gemeinsames Ziel', count: 'Anzahl Trainings', next: 'Nächstes Training', comeback: 'Nach längerer Pause', joint: 'Gemeinsames Training', date: 'Datum', birthday: 'Geburtstag', anniversary: 'Jahrestag', win: 'Bei Sieg', lose: 'Bei Niederlage', draw: 'Bei Unentschieden', any: 'Nach dem Battle', half: 'Zur Halbzeit', points: 'Ab einem Punktestand' }
export function condText(c: Cond): string {
  const u = unitFor(c.ex ?? ''); const day = c.date ? dateFull(Date.parse(`${c.date}T12:00`)) : ''
  switch (c.t) {
    case 'weight': return `${c.name}, ${kg(c.kg, u)}`; case 'reps': return `${c.name}, ${plural(c.reps ?? 0, 'Wiederholung', 'Wiederholungen')}${c.kg ? ` mit ${kg(c.kg, u)}` : ''}`; case 'record': return c.name ? `Neuer Rekord bei ${c.name}` : 'Neuer persönlicher Rekord'
    case 'count': return `${c.n}. Training`; case 'comeback': return `Erstes Training nach ${c.days} Tagen Pause`; case 'date': return day; case 'birthday': return `Geburtstag, ${day}`; case 'anniversary': return `Jahrestag, ${day}`; case 'points': return `${c.n} Punkte im Battle`; case 'next': return 'Nächstes Training'; case 'goal': return c.name ? `Gemeinsames Ziel: ${c.name}` : 'Gemeinsames Ziel erreicht'; default: return COND[c.t]
  }
}
export const reachedText = (n: Note) => { const r = n.reached; const c = n.cond; if (!c) return ''; const u = unitFor(c.ex ?? ''); return c.t === 'weight' && r?.kg ? `${c.name}, ${kg(r.kg, u)}` : c.t === 'record' && r?.name ? `Rekord bei ${r.name}${r.kg ? `, ${num(r.kg)} kg` : ''}` : c.t === 'award' && r?.name ? r.name : condText(c) }
/** Aus dem Archiv geöffneter Brief */
export const letter = store<Note | null>(null)
const low = (s?: string | null) => (s ?? '').toLocaleLowerCase('de')

/** Neu freigeschaltete Nachricht, erst wenn kein Training läuft und nichts anderes offen ist */
export function LetterHost() {
  const s = useStore(social); const busy = !!useActive(); const path = useStore(route); const aw = useStore(reveal.store); const open = useStore(letter); const [seen, setSeen] = useState<Set<string> | null>(null)
  useEffect(() => { void db.meta.get('letters').then(m => setSeen(new Set((m?.value as string[] | undefined) ?? []))) }, [])
  const next = !open && seen && !busy && !aw.length && !/^\/(rueckblick|session)/.test(path) ? s?.notes.find(n => !n.mine && n.unlocked && !n.opened && !seen.has(n.id)) : undefined
  // Der offene Brief bleibt stehen, auch wenn er inzwischen als geöffnet gilt
  const hold = useRef<Note | null>(null); if (!hold.current && next) hold.current = next; const cur = hold.current
  const done = (id: string) => { hold.current = null; const l = new Set(seen ?? []); l.add(id); setSeen(l); void db.meta.put({ id: 'letters', value: [...l].slice(-600) }) }
  if (open) return <Letter key={open.id} n={open} me={s?.me.name} onClose={() => { done(open.id); letter.set(null) }} />
  return cur ? <Letter key={cur.id} n={cur} me={s?.me.name} onClose={() => done(cur.id)} /> : null
}
function Letter({ n, me, onClose }: { n: Note; me?: string; onClose: () => void }) {
  const st = useData().settings; const [step, setStep] = useState<'closed' | 'opening' | 'open'>(n.opened || n.mine ? 'open' : 'closed'); const box = useRef<HTMLDivElement>(null); const days = Math.max(0, Math.floor((Date.parse(n.unlocked ?? n.created) - Date.parse(n.created)) / 864e5)); const [out, setOut] = useState(false)
  useEffect(() => { const o = document.body.style.overflow; document.body.style.overflow = 'hidden'; box.current?.focus({ preventScroll: true }); const k = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }; addEventListener('keydown', k); return () => { document.body.style.overflow = o; removeEventListener('keydown', k) } }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const close = () => { setOut(true); setTimeout(onClose, calm() ? 0 : 240) }
  const open = () => { if (step !== 'closed') return; setStep('opening'); setTimeout(() => setStep('open'), calm() ? 0 : 1050); act(st, 'note_open', { p_id: n.id }).catch(() => {}) }
  return createPortal(<div ref={box} tabIndex={-1} className={`letter ${out ? 'out' : ''}`} role="dialog" aria-modal="true" aria-label={n.mine ? 'Deine Nachricht' : `Nachricht von ${n.other?.name}`} data-testid="letter">
    {step !== 'open' ? <div className="grid justify-items-center"><button className={`envelope ${step === 'opening' ? 'go' : ''}`} aria-label="Brief öffnen" onClick={open}><span className="back" /><span className="paper" /><span className="front" /><span className="flap" /></button>
      <div className={`cap ${step === 'opening' ? 'go' : ''}`} lang="en"><p className="text-[27px] leading-tight font-medium tracking-[-.03em]">for {low(me) || 'you'}.</p><p className="text-[17px] text-[var(--ink-2)] mt-1">from {low(n.other?.name)}</p><p className="sub mt-5" lang="de">{days ? `vor ${plural(days, 'Tag', 'Tagen')} hinterlegt` : 'heute hinterlegt'}</p><Btn className="mt-6 min-w-[180px]" onClick={open}>öffnen</Btn><button className="link block mx-auto mt-3 min-h-[44px]" lang="de" onClick={close}>Später</button></div></div>
      : <div className="sheetpaper"><Body n={n} /><div className="mt-7 pt-4 border-t border-black/10 text-[13px] text-black/60 leading-relaxed"><p>{n.mine ? `Für ${n.other?.name ?? 'dein Duo'}` : `Von ${n.other?.name ?? 'früher'}`}, geschrieben am {dateFull(Date.parse(n.created))}</p>{n.unlocked && <p>{reachedText(n)}, {dateFull(Date.parse(n.unlocked))}</p>}{n.battleName && <p>{n.battleName}</p>}</div><Btn className="w-full mt-5 !bg-[#1b1e1a] !text-[#e9e8e1]" onClick={close}>Schließen</Btn></div>}
  </div>, document.body)
}
function Body({ n }: { n: Note }) {
  return <>{n.media && <Media path={n.media} kind={n.kind!} />}{n.kind === 'voucher' ? <Voucher title={n.body?.title ?? ''} text={n.body?.text ?? ''} color={n.body?.color} /> : n.body?.text ? <p className={`whitespace-pre-line break-words text-[19px] leading-[1.5] tracking-[-.01em] ${n.media ? 'mt-5' : ''}`}>{n.body.text}</p> : null}</>
}
export const VOUCHER = ['#4d5442', '#995e49', '#3b4a52', '#1b1e1a']
export function Voucher({ title, text, color = VOUCHER[0] }: { title: string; text: string; color?: string }) {
  return <div className="voucher" style={{ background: color }}><span className="absolute inset-0 opacity-40" style={{ backgroundImage: `url(${asset('bg/grain.png')})`, mixBlendMode: 'overlay' }} /><p className="relative text-[14px] opacity-75">Gutschein</p><p className="relative text-[27px] leading-[1.12] font-medium tracking-[-.035em] mt-6 break-words">{title || 'Wofür?'}</p>{text && <p className="relative text-[15px] mt-2.5 opacity-85 whitespace-pre-line break-words">{text}</p>}</div>
}
/** Privates Bild, Ton oder Video. Geladen wird erst beim Öffnen, abgespielt nur auf Antippen. */
function Media({ path, kind }: { path: string; kind: string }) {
  const st = useData().settings; const [u, setU] = useState<string | null>(null); const [err, setErr] = useState(false)
  useEffect(() => { let x = ''; let off = false; fetchMedia(st, path).then(b => { if (off) return; x = URL.createObjectURL(b); setU(x) }).catch(() => setErr(true)); return () => { off = true; if (x) URL.revokeObjectURL(x) } }, [path]) // eslint-disable-line react-hooks/exhaustive-deps
  if (err) return <p className="text-[15px] text-black/60">Die Datei lässt sich gerade nicht laden. Prüfe dein Internet und öffne die Nachricht später noch einmal.</p>
  if (!u) return <div className="rounded-[18px] bg-black/[.06] h-[180px] grid place-items-center text-[14px] text-black/55">Wird geladen</div>
  return kind === 'photo' ? <img src={u} alt="Foto aus der Nachricht" className="w-full rounded-[18px]" /> : kind === 'video' ? <video src={u} controls playsInline preload="metadata" className="w-full rounded-[18px] bg-black max-h-[62dvh]" /> : <Sound src={u} dark />
}
export function Sound({ src, dark }: { src: string; dark?: boolean }) {
  const a = useRef<HTMLAudioElement>(null); const [on, setOn] = useState(false); const [t, setT] = useState(0); const [d, setD] = useState(0)
  return <div className={`flex items-center gap-4 rounded-[20px] p-3 pr-5 ${dark ? 'bg-black/[.07]' : 'bg-white/[.07]'}`}><audio ref={a} src={src} preload="metadata" onPlay={() => setOn(true)} onPause={() => setOn(false)} onEnded={() => { setOn(false); setT(0) }} onTimeUpdate={e => setT(e.currentTarget.currentTime)} onLoadedMetadata={e => { const x = e.currentTarget.duration; if (Number.isFinite(x)) setD(x) }} />
    <button className="press w-[52px] h-[52px] rounded-full grid place-items-center shrink-0" style={{ background: dark ? '#1b1e1a' : '#e4e3da', color: dark ? '#e9e8e1' : '#171a16' }} aria-label={on ? 'Pause' : 'Abspielen'} onClick={() => { const x = a.current!; if (on) x.pause(); else x.play().catch(() => toast('Abspielen ist hier nicht möglich')) }}>{on ? <Pause size={18} fill="currentColor" strokeWidth={0} /> : <Play size={18} fill="currentColor" strokeWidth={0} className="ml-0.5" />}</button>
    <span className="flex-1"><span className="block">Sprachnachricht</span><span className="block h-[3px] rounded-full mt-2.5 overflow-hidden" style={{ background: dark ? 'rgba(0,0,0,.14)' : 'rgba(255,255,255,.16)' }}><span className="block h-full origin-left" style={{ background: 'currentColor', transform: `scaleX(${d ? Math.min(1, t / d) : 0})`, transition: 'transform .25s linear' }} /></span></span><span className="mono text-[14px]">{clock(Math.round(on || t ? t : d))}</span></div>
}
