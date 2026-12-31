import { useEffect, useState, type ReactNode } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { useActive } from '../lib/active'
import { may } from '../lib/consent'
import { useData } from '../lib/data'
import { patchSettings } from '../lib/db'
import { flag } from '../lib/remote'
import { round } from '../lib/energy'
import { ago, hm, num } from '../lib/format'
import { val, ZONE } from '../lib/adapt'
import { useVital } from '../lib/usevital'
import { advice, night, sleepScore, vitalCfg, type VitalCfg } from '../lib/vital'
import { need } from '../ui/consent'
import { TONE } from '../ui/adapt'
import { Btn, Header, Page, Rows, Sheet, Text, ToggleRow } from '../ui/kit'
import { back, DEMO, go, toast, useStore } from '../ui/store'
import { pinOk } from './pin'
import { Hair } from '../ui/vital'
import type { Data } from '../lib/data'
import { PRODUCT_URL } from '../../band/simulator/product.js'
import { band, demoBody, label, saved } from './store'
import { Load, loadWord, Recovery } from './Recovery'
import { Burned, Heart, Steps, useBurn } from './Values'
import { Sleep, sleepWord } from './Sleep'
import { Journal } from './Journal'
import { Setup } from './Setup'

export const Demo = () => <span className="inline-block rounded-full px-2.5 py-[3px] text-[12.5px] leading-tight" style={{ background: 'rgba(192,171,131,.16)', color: '#d3bf98' }}>Demodaten</span>
export const setVital = (d: Pick<Data, 'settings'>, p: Partial<VitalCfg>) => patchSettings({ vital: { ...vitalCfg(d.settings), ...p } })
/** Werte des Simulators ersetzen auf diesen Seiten die Tageswerte. Gespeichert wird davon nichts. */
export function useBody() { const b = useStore(band); return b.demo && b.phase === 'on' && b.days.length ? demoBody(b.days) : null }
export function useDay() { const d = useData(); const b = useStore(band); const l = b.demo && b.phase === 'on' && b.days.length ? b.days : null; const key = l ? cached(l) : null; return { d, x: useVital(d, key) } }
let last: { l: unknown; v: ReturnType<typeof demoBody> } | null = null; const cached = (l: Parameters<typeof demoBody>[0]) => { if (last?.l !== l) last = { l, v: demoBody(l) }; return last.v }
type Open = 'erholung' | 'belastung' | 'schlaf' | 'puls' | 'schritte' | 'verbrauch' | 'journal' | 'setup' | null
const known = (p?: string): Open => (p === 'werte' ? 'puls' : ['erholung', 'belastung', 'schlaf', 'puls', 'schritte', 'verbrauch', 'journal'].includes(p ?? '') ? (p as Open) : null)
const FADE = 'linear-gradient(transparent, #000 22%, #000 80%, transparent)'
/** Das Armband. Die Uhrzeit leuchtet auf, solange die Verbindung steht. */
const Pic = ({ on }: { on: boolean }) => <span className="relative block w-[190px] h-[196px]" aria-hidden><span className="absolute inset-0" style={{ background: 'radial-gradient(50% 50% at 50% 48%, rgba(196,202,180,.3), transparent)' }} /><span className="absolute left-[47px] w-[96px] h-full overflow-hidden" style={{ WebkitMaskImage: FADE, maskImage: FADE }}><img src={PRODUCT_URL} alt="" draggable={false} className="absolute left-0 top-[-12px] w-[96px]" style={{ filter: 'brightness(1.55)' }} /><span className="absolute left-[33px] top-[112px] text-[10px] leading-none tracking-[-.02em] transition-opacity duration-700" style={{ opacity: on ? 0.9 : 0 }}>{new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</span></span></span>

/** Eine Seite, drei Werte. Alles Weitere liegt einen Tipp dahinter. */
export function Today({ open }: { open?: string }) {
  const { d, x } = useDay(); const b = useStore(band); const v = useStore(saved); const live = !!useActive(); const [sheet, set] = useState<Open>(known(open)); useEffect(() => { set(known(open)) }, [open]); const shut = () => { set(null); if (known(open)) go('/band', true) }
  const ok = x.demo || may('health'); const r = x.ready; const s = x.strain; const n = night(x.ix, x.day); const sc = sleepScore(x.ix, x.day, x.v); const linked = b.phase === 'on'
  const beat = linked && b.pulse && Date.now() - b.pulse.at < 6e4 ? b.pulse.v : null; const rhr = val(x.ix, 'rhr', x.day); const steps = val(x.ix, 'steps', x.day); const burn = useBurn(d, x)
  const state = linked ? ['Verbunden', b.status?.b != null && `${b.status.b} %`].filter(Boolean).join(', ') : b.phase === 'connecting' ? 'Wird verbunden' : v.last ? `Zuletzt ${ago(v.last)}` : 'Nicht verbunden'
  const big: [Open, string, string, string, ReactNode][] = [
    ['erholung', 'Regeneration', r.score == null ? '–' : String(r.score), r.score == null ? 'Folgt bald' : ZONE[r.zone!], <Hair v={r.score} max={100} band={r.score == null ? null : [62, 80]} tone={r.zone ? TONE[r.zone] : undefined} />],
    ['belastung', 'Belastung', num(s.score, 1), loadWord(s), <Hair v={s.score} max={20} band={s.target} />],
    ['schlaf', 'Schlaf', n ? hm(n.h * 3600) : '–', sc ? sleepWord(sc.score) : n ? '' : 'Keine Messung', <Hair v={sc?.score ?? null} max={100} band={sc ? [80, 100] : null} />]]
  const small: [Open, string, string | null, string][] = [['puls', beat || rhr == null ? 'Herzfrequenz' : 'Ruhepuls', beat ? String(beat) : rhr == null ? null : num(rhr, 0), 'bpm'], ['schritte', 'Schritte', steps == null ? null : num(steps, 0), ''], ...(flag('energy') ? [['verbrauch', 'Verbrannt', burn ? num(round(burn.active), 0) : null, 'kcal'] as [Open, string, string | null, string]] : [])]
  return <Page docked={live}><Header title={<span className="sr-only">RØK Band</span>} onBack={() => back('/')} right={<div className="flex items-center gap-2">{x.demo && <Demo />}<button className="pill press" aria-label="Geräteeinstellungen" onClick={() => go('/band/geraet')}><SlidersHorizontal size={18} strokeWidth={1.5} /></button></div>} />
    <button className="press w-full grid justify-items-center -mt-3" aria-label={v.key || linked ? 'Armband' : 'Armband einrichten'} onClick={() => (linked ? go('/band/geraet') : set('setup'))}><Pic on={linked} /><span className="text-[17px] font-medium tracking-[-.02em] mt-1">{b.demo && linked ? 'Simulator' : label(v.name)}</span>{v.key || linked || b.phase === 'connecting' ? <span className="sub flex items-center gap-2 mt-0.5" role="status"><i className={`w-[5px] h-[5px] rounded-full ${b.syncing != null || b.phase === 'connecting' ? 'animate-pulse' : ''}`} style={{ background: linked ? 'var(--accent)' : 'rgba(233,232,225,.32)' }} />{state}</span> : <span className="link !py-0.5 underline underline-offset-4 decoration-white/25">Einrichten</span>}</button>
    {ok ? <><div className="grid grid-cols-3 gap-5 mt-9 px-1">{big.map(([id, l, w, t, h], i) => <button key={id} className="press text-left min-w-0" onClick={() => set(id)} style={{ animation: `band-in .5s ${i * 60}ms cubic-bezier(.22,.8,.24,1) both` }}><span className="block text-[13.5px] text-[var(--ink-2)]">{l}</span><span className={`block text-[42px] leading-none font-light tracking-[-.065em] mt-3 whitespace-nowrap ${w === '–' ? 'opacity-35' : ''}`} data-testid={id}>{w}</span><span className="block mt-4">{h}</span><span className="block text-[13.5px] mt-1.5 min-h-[19px]">{t}</span></button>)}</div>
      <div className="glass overflow-hidden grid mt-8" style={{ gridTemplateColumns: `repeat(${small.length}, 1fr)` }}>{small.map(([id, l, w, u]) => <button key={id} className="press text-left px-[15px] py-3.5 min-w-0" onClick={() => set(id)}><span className={`block text-[21px] leading-tight tracking-[-.035em] whitespace-nowrap ${w == null ? 'opacity-35' : ''}`}>{w ?? '–'}{w != null && u && <span className="text-[12.5px] tracking-normal text-[var(--ink-2)]"> {u}</span>}</span><span className="sub block truncate">{l}</span></button>)}</div>
      {x.v.tip && r.score != null && <p className="text-[17px] leading-snug tracking-[-.015em] mt-8 px-1 max-w-[34ch]">{advice(r, s, { planned: x.planned, done: x.done }, true)}</p>}
      {x.v.journal && <div className="mt-5 px-1"><button className="link" onClick={() => set('journal')}>{d.body.some(y => y.date === x.day && y.key.startsWith('j:')) ? 'Tagebuch ansehen' : 'Tagebuch ausfüllen'}</button></div>}</>
      : <div className="mt-10 px-1 grid justify-items-center text-center"><p className="text-[var(--ink-2)] max-w-[30ch]">Für Schlaf, Puls und Schritte braucht RØK deine Zustimmung.</p><Btn sm className="mt-4" onClick={() => void need('health')}>Ansehen</Btn></div>}
    {(sheet === 'setup' || (b.phase === 'code' && !b.demo)) ? <Setup onClose={shut} /> : ok && (sheet === 'erholung' ? <Recovery onClose={shut} /> : sheet === 'belastung' ? <Load onClose={shut} /> : sheet === 'schlaf' ? <Sleep onClose={shut} /> : sheet === 'puls' ? <Heart onClose={shut} live={beat} /> : sheet === 'schritte' ? <Steps onClose={shut} /> : sheet === 'verbrauch' ? <Burned onClose={shut} b={burn} /> : sheet === 'journal' ? <Journal onClose={shut} /> : null)}</Page>
}
/** Was gezeigt wird, solange die Erweiterung aus ist. Beim ersten Einschalten wird der PIN von der Verpackung verlangt, nur die Demo ist frei. */
export function Intro() {
  const { settings: st } = useData(); const [ask, setAsk] = useState(false); const [pin, setPin] = useState(''); const [bad, setBad] = useState(false); const [busy, setBusy] = useState(false); const on = () => patchSettings({ bandPin: st.bandPin || !DEMO, ext: { ...st.ext, band: true } })
  const check = async () => { setBusy(true); const ok = await pinOk(pin).catch(() => false); setBusy(false); if (!ok) return setBad(true); await on(); toast('RØK Band ist eingeschaltet') }
  return <Page><Header title="RØK Band" onBack={() => back('/einstellungen/erweiterungen')} /><Rows><ToggleRow label="RØK Band" sub={DEMO || st.bandPin ? 'Ausgeschaltet verschwindet alles, deine Werte bleiben' : 'Mit dem PIN von der Verpackung'} on={false} set={() => (DEMO || st.bandPin ? void on() : setAsk(true))} /></Rows><p className="sub mt-4 px-1 leading-relaxed">Regeneration, Belastung und Schlaf auf einen Blick, dazu Übung, Satz und Pause am Handgelenk.{DEMO ? '' : ' Zum Einschalten brauchst du einmal den PIN, der auf der Verpackung deines Armbands steht.'}</p>
    {ask && <Sheet title="PIN eingeben" sub="Steht auf der Verpackung deines Armbands" onClose={() => { setAsk(false); setBad(false); setPin('') }} footer={<Btn className="w-full" disabled={!pin.trim() || busy} onClick={() => void check()}>Einschalten</Btn>}><form onSubmit={e => { e.preventDefault(); if (pin.trim() && !busy) void check() }}><Text label="PIN" placeholder="PIN" autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} maxLength={24} value={pin} set={v => { setPin(v); setBad(false) }} /></form>{bad && <p role="alert" className="mt-3 px-1">Dieser PIN stimmt nicht.</p>}</Sheet>}</Page>
}
