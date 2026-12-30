import { useState, type ReactNode } from 'react'
import { ChevronRight, SlidersHorizontal } from 'lucide-react'
import { useActive } from '../lib/active'
import { may } from '../lib/consent'
import { useData } from '../lib/data'
import { patchSettings } from '../lib/db'
import { addDays, hm, num } from '../lib/format'
import { ZONE } from '../lib/adapt'
import { useVital } from '../lib/usevital'
import { advice, bedtime, clockOf, night, sleepScore, vitalCfg, type VitalCfg } from '../lib/vital'
import { need } from '../ui/consent'
import { syncText, TONE, useSynced } from '../ui/adapt'
import { Btn, Empty, Header, Page, Row, Rows, Sheet, Text, ToggleRow } from '../ui/kit'
import { back, DEMO, go, toast, useStore } from '../ui/store'
import { pinOk } from './pin'
import { Hair } from '../ui/vital'
import type { Data } from '../lib/data'
import { alarmFor, band, demoBody } from './store'

export const Demo = () => <span className="inline-block rounded-full px-2.5 py-[3px] text-[12.5px] leading-tight" style={{ background: 'rgba(192,171,131,.16)', color: '#d3bf98' }}>Demodaten</span>
export const setVital = (d: Pick<Data, 'settings'>, p: Partial<VitalCfg>) => patchSettings({ vital: { ...vitalCfg(d.settings), ...p } })
/** Werte des Simulators ersetzen auf diesen Seiten die Tageswerte. Gespeichert wird davon nichts. */
export function useBody() { const b = useStore(band); return b.demo && b.phase === 'on' && b.days.length ? demoBody(b.days) : null }
export function useDay() { const d = useData(); const b = useStore(band); const l = b.demo && b.phase === 'on' && b.days.length ? b.days : null; const key = l ? cached(l) : null; return { d, x: useVital(d, key) } }
let last: { l: unknown; v: ReturnType<typeof demoBody> } | null = null; const cached = (l: Parameters<typeof demoBody>[0]) => { if (last?.l !== l) last = { l, v: demoBody(l) }; return last.v }
/** Rahmen aller Seiten: Einwilligung, Kennzeichnung und Weg zurück */
export function Frame({ title, to = '/band', right, children, demo }: { title: string; to?: string; right?: ReactNode; children: ReactNode; demo: boolean }) {
  const live = !!useActive(); return <Page docked={live}><Header title={title} onBack={() => back(to)} right={right ?? (demo ? <Demo /> : undefined)} />{demo || may('health') ? children : <Empty title="Noch keine Einwilligung"><p>Schlaf, Puls und Schritte sind Gesundheitswerte. RØK verwendet sie nur, wenn du zustimmst.</p><Btn sm className="mt-5" onClick={() => void need('health')}>Ansehen</Btn></Empty>}</Page>
}
/** Große Zahl einer Detailseite */
export const Hero = ({ v, label, sub, children }: { v: ReactNode; label: string; sub?: ReactNode; children?: ReactNode }) => <div className="px-1 pt-3"><div className="text-[84px] leading-[.9] font-light tracking-[-.065em]" data-testid="hero">{v}</div><p className="text-[19px] font-medium tracking-[-.02em] mt-4">{label}</p>{sub && <p className="text-[var(--ink-2)] leading-relaxed mt-1 max-w-[38ch]">{sub}</p>}{children && <div className="mt-5">{children}</div>}</div>

export function Today() {
  const { d, x } = useDay(); const b = useStore(band); const sync = useSynced(); const r = x.ready; const s = x.strain; const n = night(x.ix, x.day); const sc = sleepScore(x.ix, x.day, x.v); const bed = bedtime(x.ix, x.day, x.v, alarmFor(addDays(x.day, 1))); const jr = x.v.journal && d.body.some(y => y.date === x.day && y.key.startsWith('j:'))
  const Half = ({ label, v, sub, to, children }: { label: string; v: string; sub: string; to: string; children: ReactNode }) => <button className="glass press text-left px-[18px] pt-4 pb-4 overflow-hidden" onClick={() => go(to)}><span className="block text-[15px] text-[var(--ink-2)]">{label}</span><span className="block text-[40px] leading-none font-light tracking-[-.055em] mt-3">{v}</span><span className="block mt-4">{children}</span><span className="sub block mt-2">{sub}</span></button>
  return <Frame title="RØK Band" to="/" demo={x.demo} right={<div className="flex items-center gap-2">{x.demo && <Demo />}<button className="pill press" aria-label="Armband und Einstellungen" onClick={() => go('/band/geraet')}><SlidersHorizontal size={18} strokeWidth={1.5} /></button></div>}>
    <button className="glass press w-full text-left px-[18px] pt-[18px] pb-5 mt-1 overflow-hidden" onClick={() => go('/band/erholung')}><span className="flex justify-between text-[15px] text-[var(--ink-2)]"><span>Erholung</span><ChevronRight size={17} strokeWidth={1.6} className="opacity-50" /></span>
      <span className="flex items-end justify-between gap-4 mt-3"><span className="text-[84px] leading-[.82] font-light tracking-[-.065em]" data-testid="recovery">{r.score ?? '–'}</span><span className="text-right text-[17px] font-medium tracking-[-.02em] pb-1">{r.score == null ? 'Noch zu wenig Daten' : ZONE[r.zone!]}</span></span><span className="block mt-6"><Hair v={r.score} max={100} band={[62, 80]} tone={r.zone ? TONE[r.zone] : undefined} /></span></button>
    <div className="grid grid-cols-2 gap-3 mt-3"><Half label="Schlaf" v={n ? hm(n.h * 3600) : '–'} sub={sc ? `Wertung ${sc.score}` : 'Keine Messung'} to="/band/schlaf"><Hair v={sc?.score ?? null} max={100} band={[80, 100]} /></Half><Half label="Belastung" v={num(s.score, 1)} sub={s.target ? `Passend ${num(s.target[0], 0)} bis ${num(s.target[1], 0)}` : 'Ziel folgt mit mehr Trainings'} to="/band/belastung"><Hair v={s.score} max={20} band={s.target} /></Half></div>
    <p className="text-[17px] leading-snug tracking-[-.015em] mt-6 px-1 max-w-[36ch]">{advice(r, s, { planned: x.planned, done: x.done })}</p>
    <Rows className="mt-6">{bed && <Row label={`Schlafen ab ${clockOf(bed.at)}`} sub={`Für ${hm(bed.need.total * 3600)} h bis ${clockOf(bed.wake)}`} chevron onClick={() => go('/band/schlaf')} />}<Row label="Körperwerte" sub="Puls, Schritte und deine üblichen Bereiche" chevron onClick={() => go('/band/werte')} /><Row label="Tagebuch" sub={x.v.journal ? (jr ? 'Heute ausgefüllt' : 'Heute noch offen') : 'Ausgeschaltet'} chevron onClick={() => go('/band/journal')} /></Rows>
    <p className="sub mt-4 px-1">{x.demo ? 'Schlaf, Puls und Schritte sind Demodaten vom Simulator.' : `${syncText(sync)}.${b.phase === 'on' ? ' Armband verbunden.' : ''}`}</p></Frame>
}
/** Was gezeigt wird, solange die Erweiterung aus ist. Beim ersten Einschalten wird der PIN von der Verpackung verlangt, nur die Demo ist frei. */
export function Intro() {
  const { settings: st } = useData(); const [ask, setAsk] = useState(false); const [pin, setPin] = useState(''); const [bad, setBad] = useState(false); const [busy, setBusy] = useState(false); const on = () => patchSettings({ bandPin: st.bandPin || !DEMO, ext: { ...st.ext, band: true } })
  const check = async () => { setBusy(true); const ok = await pinOk(pin).catch(() => false); setBusy(false); if (!ok) return setBad(true); await on(); toast('RØK Band ist eingeschaltet') }
  return <Page><Header title="RØK Band" onBack={() => back('/einstellungen/erweiterungen')} /><Rows><ToggleRow label="RØK Band" sub={DEMO || st.bandPin ? 'Ausgeschaltet verschwindet alles, deine Werte bleiben' : 'Mit dem PIN von der Verpackung'} on={false} set={() => (DEMO || st.bandPin ? void on() : setAsk(true))} /></Rows><p className="sub mt-4 px-1 leading-relaxed">Erholung, Belastung und Schlaf auf einen Blick, dazu Übung, Satz und Pause am Handgelenk.{DEMO ? '' : ' Zum Einschalten brauchst du einmal den PIN, der auf der Verpackung deines Armbands steht.'}</p>
    {ask && <Sheet title="PIN eingeben" sub="Steht auf der Verpackung deines Armbands" onClose={() => { setAsk(false); setBad(false); setPin('') }} footer={<Btn className="w-full" disabled={!pin.trim() || busy} onClick={() => void check()}>Einschalten</Btn>}><form onSubmit={e => { e.preventDefault(); if (pin.trim() && !busy) void check() }}><Text label="PIN" placeholder="PIN" autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} maxLength={24} value={pin} set={v => { setPin(v); setBad(false) }} /></form>{bad && <p role="alert" className="mt-3 px-1">Dieser PIN stimmt nicht.</p>}</Sheet>}</Page>
}
