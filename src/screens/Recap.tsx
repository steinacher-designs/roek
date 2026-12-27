import { track } from '../lib/usage'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Download, Film, Pause, Play, RotateCcw, Share, Volume2, VolumeX, X } from 'lucide-react'
import { useData } from '../lib/data'
import { patchSettings } from '../lib/db'
import { buildRecap, recaps, RECAP_CATS, seenKey, slideText, type RecapInfo, type Slide } from '../lib/recap'
import { drawFrame, loadAssets, monthLook, photosOf, settled, slidePng, slideSec, SW, SWAP, yearLook, clearGrounds, type Assets, type Deck } from '../lib/scene'
import { playScore } from '../lib/score'
import { canFilm, filmSec, makeFilm, saveFile, shareFile } from '../lib/film'
import { plural } from '../lib/format'
import { flag } from '../lib/remote'
import { Btn, Empty, Header, Page, Row, Rows, Section, Sheet, ToggleRow } from '../ui/kit'
import { asset, back, go, toast, useStore, clockStore } from '../ui/store'

export default function Recap({ id }: { id: string }) {
  useEffect(() => { if (id) track('recap_view') }, [id])
  const d = useData(); const l = useMemo(() => recaps(d), [d.sessions, d.activities]) // eslint-disable-line react-hooks/exhaustive-deps
  const r = l.find(x => x.key === id); return r ? <Story key={r.key} r={r} /> : <Archive l={l} />
}
function Archive({ l }: { l: RecapInfo[] }) {
  const y = l.filter(r => r.kind === 'year'); const months = new Map<number, RecapInfo[]>(); l.filter(r => r.kind === 'month').forEach(r => months.set(r.year, [...(months.get(r.year) ?? []), r]))
  return <Page docked><Header title="Rückblicke" onBack={() => back('/analyse')} />{!l.length && <Empty title="Noch kein Rückblick">Der erste entsteht nach einem vollen Monat.</Empty>}
    {y.map(r => <button key={r.key} className="press block w-full text-left mb-7" onClick={() => go(`/rueckblick/${r.key}`)}><span className="block text-[clamp(96px,31vw,150px)] leading-[.82] font-medium tracking-[-.075em] -ml-1.5">{r.year}</span><span className="flex items-center gap-2.5 mt-4 text-[17px]"><Play size={15} fill="currentColor" strokeWidth={0} />RØK Wrapped{r.preliminary ? ', vorläufig bis 31. Dezember' : ''}</span></button>)}
    {[...months].map(([yr, m]) => <Section key={yr} title={String(yr)}><Rows>{m.map(r => <Row key={r.key} label={r.title.replace(` ${yr}`, '')} sub={plural(r.count, 'Einheit', 'Einheiten')} onClick={() => go(`/rueckblick/${r.key}`)} />)}</Rows></Section>)}</Page>
}
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches

function Story({ r }: { r: RecapInfo }) {
  const d = useData(); const s = d.settings; const look = useMemo(() => (r.kind === 'year' ? yearLook(r.year) : monthLook(r.month)), [r]); const seed = r.year + r.month * 31
  const [extra, setExtra] = useState<Slide[]>([]); const slides = useMemo(() => { const l = buildRecap(r, d); return extra.length && l.length ? [...l.slice(0, -1), ...extra, l[l.length - 1]] : l }, [r.key, r.count, extra]) // eslint-disable-line react-hooks/exhaustive-deps
  const [assets, setAssets] = useState<Assets | null>(null); const [i, setI] = useState(0); const [held, setHeld] = useState(false); const [stop, setStop] = useState(false); const [sheet, setSheet] = useState(false); const [ended, setEnded] = useState(false); const [run, setRun] = useState(0); const sound = s.recapSound
  const cv = useRef<HTMLCanvasElement>(null); const bars = useRef<HTMLDivElement>(null); const st = useRef({ i: 0, t: 0, prev: null as number | null, last: 0 }); const paused = held || sheet || stop; const pz = useRef(paused); pz.current = paused; const deck = useMemo<Deck | null>(() => (assets ? { slides, look, assets } : null), [assets, slides, look])
  const close = () => back('/analyse')
  const jump = (k: number) => { const q = st.current; if (k >= slides.length) { q.t = slideSec({ slides, look, assets: assets! }, q.i); setEnded(true); return } const n = Math.max(0, k); q.prev = n > q.i ? q.i : null; q.i = n; q.t = n < q.i ? 0 : 0; setEnded(false); setI(n) }
  const again = () => { st.current = { i: 0, t: 0, prev: null, last: 0 }; setI(0); setEnded(false); setRun(run + 1) }
  useEffect(() => { let on = true; void Promise.all([loadAssets(photosOf(look), asset), s.ext.fuel && s.fuel?.wrapped && flag('fuel') ? import('../fuel/wrap').then(m => m.fuelSlide(r, s.name.trim().split(/\s+/)[0] ?? '')).catch(() => null) : null, s.ext.studio && s.studio?.wrapped !== false && flag('studio') ? import('../studio/wrap').then(m => m.studioSlides(r, s.name.trim().split(/\s+/)[0] ?? '')).catch(() => []) : []]).then(([a, x, y]) => { if (on) { setExtra([...(x ? [x] : []), ...y]); setAssets(a) } }); void patchSettings({ recapSeen: { ...s.recapSeen, [seenKey(r)]: Date.now() } }); const o = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { on = false; document.body.style.overflow = o; clearGrounds() } }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // Bildschleife
  useEffect(() => {
    const c = cv.current; if (!deck || !c) return; let raf = 0; let held = ''; let H = 1920; let k = 1; const still = reduced()
    const size = () => { const b = c.getBoundingClientRect(); H = Math.round(Math.min(2400, Math.max(1760, (SW * b.height) / b.width))); k = Math.min(1, (b.width * Math.min(2, devicePixelRatio)) / SW); c.width = Math.round(SW * k); c.height = Math.round(H * k); held = '' }; size(); addEventListener('resize', size)
    const f = (now: number) => {
      raf = requestAnimationFrame(f); const q = st.current; const dt = Math.min(0.1, (now - (q.last || now)) / 1000); q.last = now; const len = slideSec(deck, q.i); if (!pz.current && !document.hidden) q.t += dt
      const calm = still || settled(deck, q.i, q.t); if (!calm || held !== `${q.i}`) { const x = c.getContext('2d')!; x.setTransform(k, 0, 0, k, 0, 0); drawFrame(x, H, deck, q.i, still ? 30 : q.t, still || q.t >= SWAP ? null : q.prev); held = calm ? `${q.i}` : '' }
      bars.current?.querySelectorAll<HTMLElement>('i').forEach((e, n) => { e.style.transform = `scaleX(${n < q.i ? 1 : n > q.i ? 0 : Math.min(1, q.t / len)})` })
      if (!pz.current && q.t >= len) { if (q.i < deck.slides.length - 1) { q.prev = q.i; q.i++; q.t = 0; setI(q.i) } else setEnded(true) }
    }; raf = requestAnimationFrame(f); return () => { cancelAnimationFrame(raf); removeEventListener('resize', size) }
  }, [deck])
  // Klang: beginnt erst nach dem Antippen, das den Rückblick geöffnet hat
  useEffect(() => { if (!deck || !sound || sheet || stop) return; let a: AudioContext; try { a = new AudioContext() } catch { return } void a.resume(); const end = playScore(a, a.destination, filmSec(deck) + 40, seed, look.calm); return () => { end(); setTimeout(() => void a.close(), 600) } }, [deck, sound, sheet, stop, run]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const k = (e: KeyboardEvent) => { if (sheet) return; if (e.key === 'ArrowRight') jump(st.current.i + 1); else if (e.key === 'ArrowLeft') jump(st.current.i - 1); else if (e.key === 'Escape') close(); else if (e.key === ' ') setStop(x => !x); else return; e.preventDefault() }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) })
  const down = useRef(0); const up = (e: React.PointerEvent) => { setHeld(false); if (Date.now() - down.current > 280) return; const b = e.currentTarget.getBoundingClientRect(); jump(st.current.i + (e.clientX - b.left < b.width * 0.32 ? -1 : 1)) }
  if (!slides.length) return <Page><Header title={r.title} /><Empty title="Zu wenige Einträge für einen Rückblick" /></Page>
  const light = deck ? luma(deck, i) : false
  return createPortal(<div className="story" role="dialog" aria-label={`Rückblick ${r.title}`} data-light={light || undefined}><div className="frame">
    <canvas ref={cv} aria-hidden /><p className="sr-only" aria-live="polite">{slideText(slides[i])}</p>
    <div className="absolute inset-0 touch-none" data-testid="story-tap" onPointerDown={() => { down.current = Date.now(); setHeld(true) }} onPointerUp={up} onPointerCancel={() => setHeld(false)} onPointerLeave={() => setHeld(false)} onContextMenu={e => e.preventDefault()} />
    <div className="bars" ref={bars} aria-hidden>{slides.map((x, n) => <span key={x.id + n}><i /></span>)}</div>
    <div className="tools">{r.preliminary && i === 0 ? <span /> : <span />}<div className="flex gap-1"><button aria-label={stop ? 'Weiter' : 'Anhalten'} onClick={() => setStop(!stop)}>{stop ? <Play size={19} fill="currentColor" strokeWidth={0} /> : <Pause size={19} fill="currentColor" strokeWidth={0} />}</button><button aria-label={sound ? 'Musik aus' : 'Musik an'} aria-pressed={sound} onClick={() => void patchSettings({ recapSound: !sound })}>{sound ? <Volume2 size={20} strokeWidth={1.7} /> : <VolumeX size={20} strokeWidth={1.7} />}</button><button aria-label="Teilen" onClick={() => setSheet(true)}><Share size={19} strokeWidth={1.7} /></button><button aria-label="Schließen" onClick={close}><X size={22} strokeWidth={1.7} /></button></div></div>
    <button className="sr-only" onClick={() => jump(i - 1)}>Vorige Seite</button><button className="sr-only" onClick={() => jump(i + 1)}>Nächste Seite</button>
    {ended && <div className="again"><button className="btn btn-main press" onClick={again}><RotateCcw size={17} strokeWidth={1.8} />Noch einmal</button><button className="btn btn-main press" onClick={() => setSheet(true)}><Share size={17} strokeWidth={1.8} />Teilen</button></div>}
    {!deck && <div className="absolute inset-0 grid place-items-center text-[var(--ink-2)]">Wird vorbereitet</div>}</div>
    {sheet && assets && <ShareSheet r={r} cur={slides[i].id} deck={{ slides, look, assets }} seed={seed} onClose={() => { st.current.last = 0; setSheet(false) }} />}</div>, document.body)
}
/** Helle Seite? Dann werden die Bedienelemente dunkel. */
const luma = (d: Deck, i: number) => { const c = document.createElement('canvas'); c.width = 54; c.height = 96; const x = c.getContext('2d')!; x.scale(0.05, 0.05); drawFrame(x, 1920, d, i, 30, null); const p = x.getImageData(8, 1, 38, 8).data; let n = 0; for (let k = 0; k < p.length; k += 4) n += 0.3 * p[k] + 0.59 * p[k + 1] + 0.11 * p[k + 2]; return n / (p.length / 4) > 128 }

function ShareSheet({ r, cur, deck, seed, onClose }: { r: RecapInfo; cur: string; deck: Deck; seed: number; onClose: () => void }) {
  const d = useData(); const hide = d.settings.shareHide; const [what, setWhat] = useState(false); const [film, setFilm] = useState<number | null>(null); const [done, setDone] = useState<{ blob: Blob; name: string; silent: boolean } | null>(null); const halt = useRef(false); const [url, setUrl] = useState<string | null>(null); useStore(clockStore)
  const out = useMemo<Deck>(() => { const l = buildRecap(r, d, { share: true, hide }); const c = deck.slides.filter(x => x.kind === 'covers'); return { ...deck, slides: l.length ? [...l.slice(0, -1), ...c, l[l.length - 1]] : c } }, [hide, r.key]) // eslint-disable-line react-hooks/exhaustive-deps
  const i = out.slides.findIndex(s => s.id === cur); const strava = d.activities.some(a => a.source === 'strava' && a.day >= r.from && a.day <= r.to); const name = (e: string) => `RØK ${r.title}${e}`
  useEffect(() => { let u = ''; if (i >= 0) void slidePng(out, i).then(b => { u = URL.createObjectURL(b); setUrl(u) }); else setUrl(null); return () => { if (u) URL.revokeObjectURL(u) } }, [out, i])
  useEffect(() => () => { halt.current = true }, [])
  const img = async (save: boolean) => { const b = await slidePng(out, i); if (save) { saveFile(b, name(` ${i + 1}.png`)); toast('Bild gespeichert') } else if ((await shareFile(b, name(` ${i + 1}.png`))) === 'saved') toast('Bild gespeichert') }
  const video = async () => { halt.current = false; setDone(null); setFilm(0); try { const f = await makeFilm(out, { sound: d.settings.recapSound, seed, progress: setFilm, stop: () => halt.current }); setDone({ blob: f.blob, name: name(`.${f.ext}`), silent: f.silent }) } catch (e) { if ((e as Error).message !== 'abgebrochen') toast((e as Error).message) } setFilm(null) }
  return <Sheet over title="Teilen" sub={r.title} onClose={onClose}>
    <div className="flex gap-4"><div className="w-[108px] aspect-[9/16] rounded-[14px] overflow-hidden bg-white/[.07] shrink-0">{url && <img src={url} alt="Vorschau dieser Seite" className="w-full h-full" />}</div><div className="flex-1 grid gap-2 content-center">{i >= 0 ? <><Btn onClick={() => void img(false)}><Share size={17} strokeWidth={1.8} />Diese Seite</Btn><Btn kind="soft" onClick={() => void img(true)}><Download size={17} strokeWidth={1.8} />Speichern</Btn></> : <p className="sub">Diese Seite lässt sich nicht teilen. Ihre Daten sind ausgeblendet oder stammen von Strava.</p>}</div></div>
    <div className="rows -mx-[18px] mt-4">{film != null ? <div className="px-[17px] py-4"><div className="flex justify-between"><span>Video wird erstellt</span><span className="mono">{Math.round(film * 100)} %</span></div><div className="h-[4px] rounded-full bg-white/10 mt-3 overflow-hidden"><span className="block h-full bg-[var(--accent)] origin-left" style={{ transform: `scaleX(${film})` }} /></div><button className="link mt-2" onClick={() => { halt.current = true }}>Abbrechen</button></div>
      : done ? <div className="px-[17px] py-4 grid gap-2"><p className="sub">Fertig, {(done.blob.size / 1e6).toFixed(1).replace('.', ',')} MB.{done.silent ? ' Dieser Browser kann nur ohne Ton exportieren.' : ''}</p><Btn onClick={async () => { if ((await shareFile(done.blob, done.name)) === 'saved') toast('Video gespeichert') }}><Share size={17} strokeWidth={1.8} />Video teilen</Btn><Btn kind="soft" onClick={() => { saveFile(done.blob, done.name); toast('Video gespeichert') }}>Video speichern</Btn></div>
        : canFilm() && out.slides.length > 1 && <Row icon={<Film size={18} strokeWidth={1.6} />} label="Ganzer Rückblick als Video" sub={`${plural(out.slides.length, 'Seite', 'Seiten')}, ${Math.round(filmSec(out))} Sekunden. Lass die App dabei offen`} onClick={() => void video()} />}
      <Row label="Was andere sehen" sub={hide.length ? `Ausgeblendet: ${RECAP_CATS.filter(c => hide.includes(c[0])).map(c => c[1]).join(', ')}` : 'Alles sichtbar'} onClick={() => setWhat(!what)} />{what && RECAP_CATS.map(([k, l]) => <ToggleRow key={k} label={l} on={!hide.includes(k)} set={v => void patchSettings({ shareHide: v ? hide.filter(x => x !== k) : [...hide, k] })} />)}</div>
    {strava && <p className="sub mt-3">Aktivitäten von Strava sind im geteilten Bild nicht enthalten. Strava erlaubt keine Weitergabe an andere.</p>}</Sheet>
}
