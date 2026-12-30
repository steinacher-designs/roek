import { lazy, memo, Suspense, useEffect, useState } from 'react'
import { ChartNoAxesColumn, CalendarDays, Dumbbell, House, UserRound, Play, Pause } from 'lucide-react'
import { DataProvider, useData, checkAwards } from './lib/data'
import { active, useActive } from './lib/active'
import { AUTH, db, mediaUrl, seed, START } from './lib/db'
import { elapsed, restLeft } from './lib/calc'
import { hms } from './lib/format'
import { asset, go, route, useHour, useNow, usePadId, useStore } from './ui/store'
import { AskHost, Btn, Empty, Header, Keypad, Page, ToastHost } from './ui/kit'
import { calm } from './ui/motion'
import { Mark } from './ui/brand'
import { UpdateHint } from './ui/update'
import { firstRun, NewsHost } from './ui/newshost'
import { mark, unread } from './lib/news'
import { bgLayers, TINT } from './ui/parts'
import { RestDock } from './ui/rest'
import { useEffects } from './lib/effects'
import { autoSync, getAuth } from './lib/cloud'
import { loadSocial, socialOn, tick } from './lib/social'
import { flag, loadRemote, pull, remote } from './lib/remote'
import { loadMoves } from './lib/content'
import { startUsage } from './lib/usage'
import { loadConsent, log, missing, syncConsent } from './lib/consent'
import Home from './screens/Home'
import Training from './screens/Training'
import SessionScreen from './screens/Session'
import Onboarding from './screens/Onboarding'
import Consent from './screens/Consent'
import { AwardReveal } from './ui/plaque'

const LATER = {
  Adapt: () => import('./screens/Adapt'),
  TemplateView: () => import('./screens/TemplateView'), TemplateEdit: () => import('./screens/TemplateEdit'), ExerciseView: () => import('./screens/ExerciseView'), LogView: () => import('./screens/LogView'), Plan: () => import('./screens/Plan'), Analyse: () => import('./screens/Analyse'), Year: () => import('./screens/Year'), Routine: () => import('./screens/Routine'), Recap: () => import('./screens/Recap'), Profil: () => import('./screens/Profil'), SettingsView: () => import('./screens/SettingsView'), Awards: () => import('./screens/Awards'), Activity: () => import('./screens/Activity'), Scanner: () => import('./screens/Scanner'), Connect: () => import('./screens/Connect'), Duo: () => import('./screens/Duo'), Photos: () => import('./screens/Photos'), SharedView: () => import('./screens/SharedView'),
}
const TemplateView = lazy(LATER.TemplateView); const TemplateEdit = lazy(LATER.TemplateEdit); const ExerciseView = lazy(LATER.ExerciseView); const LogView = lazy(LATER.LogView); const Plan = lazy(LATER.Plan); const Analyse = lazy(LATER.Analyse); const Year = lazy(LATER.Year); const Routine = lazy(LATER.Routine); const Recap = lazy(LATER.Recap); const Profil = lazy(LATER.Profil); const SettingsView = lazy(LATER.SettingsView); const Awards = lazy(LATER.Awards); const Activity = lazy(LATER.Activity); const Scanner = lazy(LATER.Scanner); const Connect = lazy(LATER.Connect); const Duo = lazy(LATER.Duo); const Adapt = lazy(LATER.Adapt); const Photos = lazy(LATER.Photos); const SharedView = lazy(LATER.SharedView); const Extensions = lazy(() => LATER.Duo().then(m => ({ default: m.Extensions })))
const FUEL = () => import('./fuel'); const Fuel = lazy(FUEL)
const STUDIO = () => import('./studio'); const Studio = lazy(STUDIO); const StudioHost = lazy(() => import('./studio/Host'))
const COMBAT = () => import('./combat'); const Combat = lazy(COMBAT)
const Burn = lazy(() => import('./screens/Burn')); const Band = lazy(() => import('./band')); const BandHost = lazy(() => import('./band/Host'))
const Feedback = lazy(() => import('./screens/Feedback')); const Inbox = lazy(() => import('./screens/Feedback').then(m => ({ default: m.Inbox })))
const Off = () => <Page><Header title="Derzeit nicht verfügbar" /><Empty title="Diese Funktion ist gerade ausgeschaltet">Deine bisherigen Daten bleiben erhalten.</Empty></Page>
const LetterHost = lazy(() => import('./ui/letter').then(m => ({ default: m.LetterHost })))
/** Übrige Seiten nach dem Start nachladen, damit kein Wechsel wartet */
const preload = () => { const l = Object.values(LATER); const next = () => { const f = l.shift(); if (f) void f().catch(() => {}).then(() => setTimeout(next, 30)) }; setTimeout(next, 3600) }

const TABS = [['/', 'Home', House], ['/training', 'Training', Dumbbell], ['/plan', 'Plan', CalendarDays], ['/analyse', 'Analyse', ChartNoAxesColumn], ['/profil', 'Profil', UserRound]] as const
const tabOf = (p: string) => (p === '/' || p.startsWith('/duo') || p === '/adapt' || (p.startsWith('/band') && p !== '/band/geraet' && p !== '/band/einstellungen') || (/^\/(fuel|studio)/.test(p) && !p.endsWith('/einstellungen')) ? 0 : /^\/(training|vorlage|teilen|routine|uebung|session|log|scanner|combat)/.test(p) && p !== '/combat/einstellungen' ? 1 : p.startsWith('/plan') ? 2 : /^\/(analyse|jahr|rueckblick|aktivitaet)/.test(p) ? 3 : 4)

const Screen = memo(function Screen({ path }: { path: string }) {
  const [, a = '', id = '', x = ''] = path.split('?')[0].split('/').map(decodeURIComponent)
  switch (a) {
    case '': return <Home />
    case 'training': return <Training tab={id} />
    case 'vorlage': return x === 'bearbeiten' || id === 'neu' ? <TemplateEdit id={id} /> : <TemplateView id={id} />
    case 'routine': return <Routine key={id} id={id} />
    case 'rueckblick': return flag('recaps') ? <Recap id={id} /> : <Off />
    case 'uebung': return <ExerciseView id={id} />
    case 'session': return <SessionScreen />
    case 'log': return <LogView id={id} fresh={x === 'fertig'} />
    case 'plan': return <Plan />
    case 'analyse': return <Analyse tab={id} />
    case 'jahr': return <Year year={Number(id)} />
    case 'aktivitaet': return <Activity id={id} />
    case 'scanner': return flag('scanner') ? <Scanner id={id} /> : <Off />
    case 'profil': return <Profil />
    case 'einstellungen': return id === 'erweiterungen' ? <Extensions /> : <SettingsView page={id} />
    case 'duo': return <Duo tab={id} x={x} />
    case 'adapt': return flag('adapt') ? <Adapt page={id} /> : <Off />
    case 'fuel': return flag('fuel') ? <Fuel page={id} id={x} x={path.split('?')[0].split('/')[4] ?? ''} /> : <Off />
    case 'studio': return flag('studio') ? <Studio page={id} id={x} x={path.split('?')[0].split('/')[4] ?? ''} /> : <Off />
    case 'verbrauch': return flag('energy') ? <Burn page={id} /> : <Off />
    case 'band': return flag('band') ? <Band page={id.split('?')[0]} /> : <Off />
    case 'combat': return flag('combat') ? <Combat page={id} id={x} x={path.split('?')[0].split('/')[4] ?? ''} /> : <Off />
    case 'fotos': return <Photos />
    case 'feedback': return <Feedback />
    case 'nachrichten': return <Inbox />
    case 'teilen': return <SharedView data={id} />
    case 'auszeichnungen': return <Awards tab={id} />
    case 'verbindungen': return <Connect />
    default: return <Home />
  }
})
/** Eigene Komponente, damit der Sekundentakt nicht die ganze Oberfläche neu zeichnet */
function Effects() { useEffects(useData().settings); useHour(); return null }
function Nav({ path }: { path: string }) {
  const i = tabOf(path); const p = usePadId(); const fresh = unread(useStore(mark))
  return <nav className={`nav ${p ? 'away' : ''}`} aria-label="Hauptnavigation"><span className="mark" style={{ transform: `translateX(${i * 100}%)` }} />{TABS.map(([to, label, Icon], n) => <a key={to} href={`#${to}`} aria-current={n === i ? 'page' : undefined} className="press" onClick={() => { if (path === to && scrollY > 0) scrollTo({ top: 0, behavior: calm() ? 'instant' : 'smooth' }) }}><Icon size={19} strokeWidth={1.5} /><span>{label}</span>{fresh && to === '/profil' && <i className="news-dot absolute top-[9px] left-[calc(50%+11px)]" role="img" aria-label="Neuerungen" />}</a>)}</nav>
}
/** Kompakter Hinweis auf die laufende Einheit in allen anderen Bereichen */
function LiveDock() {
  const s = useActive(); const now = useNow(); if (!s) return null
  const r = s.rest && restLeft(s.rest, now) > 0 ? s.rest : null
  if (r) return <RestDock compact />
  const all = s.exercises.flatMap(e => e.sets)
  return <button className="dock dock-glass press rounded-full h-[56px] flex items-center gap-3 pl-5 pr-2 text-left" onClick={() => go('/session')} aria-label="Laufendes Training öffnen"><span className="w-2 h-2 rounded-full" style={{ background: s.color }} /><span className="flex-1 min-w-0"><span className="block truncate font-medium">{s.name}.</span><span className="block text-[12.5px] text-[var(--ink-2)] -mt-0.5">{s.pausedAt ? 'pausiert' : all.length ? `${all.filter(x => x.done).length} von ${all.length} Sätzen` : 'läuft'}</span></span><span className="mono text-[17px]">{hms(elapsed(s, now))}</span><span className="w-10 h-10 rounded-full grid place-items-center bg-[#e4e3da] text-[#171a16]">{s.pausedAt ? <Pause size={16} fill="currentColor" strokeWidth={0} /> : <Play size={16} fill="currentColor" strokeWidth={0} className="ml-0.5" />}</span></button>
}
function Backdrop() {
  const { settings: { appearance: a, intro } } = useData(); const [own, setOwn] = useState<string | null>(null)
  useEffect(() => { if (a.bg !== 'custom') return setOwn(null); let u = ''; void db.media.get('background').then(m => { if (m) { u = mediaUrl(m); setOwn(u) } }); return () => { if (u) URL.revokeObjectURL(u) } }, [a.bg])
  useEffect(() => { const s = document.documentElement.style; s.setProperty('--bg-bright', String(a.brightness / 100)); s.setProperty('--bg-blur', `${a.blur}px`); s.setProperty('--bg-sat', String(a.sat / 100)); s.setProperty('--glass-a', String(a.glass / 100)); s.setProperty('--accent', a.accent) }, [a])
  const url = a.bg === 'black' ? null : a.bg === 'custom' ? own : asset(`bg/${a.bg}.webp`)
  // Für die Startanimation: winzige Fassung des Hintergrunds. Vergrößert wirkt sie von selbst weichgezeichnet und kostet beim Start nichts.
  useEffect(() => {
    let off = false; const put = (img: string | null) => { if (!off) try { localStorage.setItem(START, JSON.stringify({ intro, img })) } catch { /* Speicher gesperrt */ } }
    if (!url) { put(null); return }
    const i = new Image(); i.onload = () => {
      const w = 36; const h = 78; const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d')!; const k = Math.max(w / i.naturalWidth, h / i.naturalHeight); const iw = i.naturalWidth * k; const ih = i.naturalHeight * k
      try { x.imageSmoothingQuality = 'high'; x.drawImage(i, (w - iw) / 2, (h - ih) / 2, iw, ih); const tint = TINT[a.bg]; if (tint) { x.globalCompositeOperation = 'color'; x.fillStyle = tint; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'source-over' } x.fillStyle = `rgba(10,12,10,${1 - (a.brightness / 100) * 0.62})`; x.fillRect(0, 0, w, h); put(c.toDataURL('image/png')) } catch { put(null) }
    }; i.src = url
    return () => { off = true }
  }, [url, intro, a.bg, a.brightness])
  return <div className="bg" data-black={a.bg === 'black' || undefined}>{url && <i style={{ backgroundImage: bgLayers(a.bg, url) }} />}</div>
}
/** Reiter innerhalb einer Seite behalten ihre Seite, damit die Markierung gleiten kann */
const pageKey = (p: string) => { const [, a = '', b = ''] = p.split('/'); const n = a.split('?')[0]; return /^(training|analyse|auszeichnungen)$/.test(n) ? n : n === 'duo' ? (p.split('/')[3] ? p.split('?')[0] : n) : n === 'combat' ? (/^(systeme|favoriten)?$/.test(b) ? n : p.split('?')[0]) : n === 'studio' ? (/^(suche|bibliothek|freunde)?$/.test(b.split('?')[0]) ? n : p.split('?')[0]) : n === 'fuel' ? (/^\/fuel(\/(tag|rezepte|plan|einkauf|kochen)|$)/.test(p.split('?')[0]) ? n : p.split('?')[0]) : `${n}/${b}` }
function Shell() {
  useStore(remote); const path = useStore(route); const d = useData(); const s = useActive(); const inSession = path.startsWith('/session'); const story = path.startsWith('/rueckblick/')
  useEffect(() => { document.documentElement.classList.toggle('focus-mode', inSession && !!s); document.documentElement.classList.toggle('big', d.settings.bigNumbers) }, [inSession, !!s, d.settings.bigNumbers])
  useEffect(() => { const f = () => { if (!document.hidden) void autoSync(d.settings) }; const t = setTimeout(f, 2500); document.addEventListener('visibilitychange', f); addEventListener('online', f); return () => { clearTimeout(t); document.removeEventListener('visibilitychange', f); removeEventListener('online', f) } }, [d.settings.supabaseUrl, d.settings.supabaseKey]) // eslint-disable-line react-hooks/exhaustive-deps
  // FUEL nur laden, wenn es eingeschaltet ist
  const fuel = !!d.settings.ext.fuel; useEffect(() => { if (!fuel) return; const t = setTimeout(() => void FUEL().catch(() => {}), 2600); return () => clearTimeout(t) }, [fuel])
  const stu = !!d.settings.ext.studio && flag('studio'); useEffect(() => { if (!stu) return; const t = setTimeout(() => void STUDIO().catch(() => {}), 3000); return () => clearTimeout(t) }, [stu])
  const cbt = !!d.settings.ext.combat && flag('combat'); useEffect(() => { if (!cbt) return; const t = setTimeout(() => void COMBAT().catch(() => {}), 3200); return () => clearTimeout(t) }, [cbt])
  // Gemeinsames nur abgleichen, wenn es eingeschaltet ist
  const soc = socialOn(d.settings)
  useEffect(() => { startUsage(d.settings); void pull(d.settings); const f = () => { if (!document.hidden) void pull(d.settings) }; document.addEventListener('visibilitychange', f); addEventListener('online', f); return () => { document.removeEventListener('visibilitychange', f); removeEventListener('online', f) } }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!soc) return; void loadSocial(); const f = () => { if (!document.hidden) void tick(d.settings, true) }; const t = setTimeout(f, 3200); const i = setInterval(() => { if (!document.hidden && !active.get()) void tick(d.settings) }, 90000); document.addEventListener('visibilitychange', f); addEventListener('online', f); return () => { clearTimeout(t); clearInterval(i); document.removeEventListener('visibilitychange', f); removeEventListener('online', f) } }, [soc, d.settings.name]) // eslint-disable-line react-hooks/exhaustive-deps
  // Offene Fragen zum Datenschutz einmal beim Start. Ein laufendes Training wird dafür nicht unterbrochen.
  useStore(log); const [due, setDue] = useState<'wait' | 'ask' | 'no'>(() => (d.settings.onboarded && missing().length && !active.get() ? 'wait' : 'no'))
  useEffect(() => { if (due !== 'wait') return; let on = true; const show = () => { if (on) { on = false; setDue(missing().length ? 'ask' : 'no') } }; let acc = false; try { acc = !!localStorage.getItem(AUTH) } catch { /* gesperrt */ } if (!acc || !navigator.onLine) return show(); const t = setTimeout(show, 2500); void getAuth(d.settings).then(() => syncConsent()).catch(() => {}).then(show); return () => { on = false; clearTimeout(t) } }, []) // eslint-disable-line react-hooks/exhaustive-deps
  if (d.settings.onboarded && due !== 'no') return <><Backdrop />{due === 'ask' && <Consent onDone={() => { setDue('no'); scrollTo(0, 0) }} />}<AskHost /><ToastHost /></>
  if (!d.settings.onboarded) firstRun.now = true
  if (!d.settings.onboarded) return <><Backdrop /><Onboarding /><Keypad /><AskHost /><ToastHost /></>
  return <><Backdrop /><Effects /><div key={pageKey(path)} data-live={!!s && !inSession}><Suspense fallback={<div className="page" />}><Screen path={path} /></Suspense></div>{!inSession && !story && path !== '/' && <LiveDock />}{!(inSession && s) && !story && <Nav path={path} />}<AwardReveal />{stu && <Suspense fallback={null}><StudioHost /></Suspense>}{!!d.settings.ext.band && flag('band') && <Suspense fallback={null}><BandHost /></Suspense>}{socialOn(d.settings) && <Suspense fallback={null}><LetterHost /></Suspense>}<Keypad /><UpdateHint quiet={!!s || story} /><NewsHost path={path} /><AskHost /><ToastHost /></>
}
export default function App() {
  const [state, setState] = useState<'load' | 'ok' | 'error'>('load'); const [msg, setMsg] = useState('')
  useEffect(() => {
    void (async () => {
      try {
        await db.open(); await seed(); if (import.meta.env.VITE_DEMO === '1') { await (await import('./lib/demo')).seedDemo(); if (/[?&]duo\b/.test(location.search)) await (await import('./lib/demo')).openDuo() } await loadRemote(); await loadConsent(); await loadMoves(); await active.load()
        // Smart Resume: läuft ein Training, geht es direkt zur zuletzt bearbeiteten Übung
        if (active.get() && route.get() === '/') go('/session', true)
        setState('ok'); preload(); void checkAwards()
      } catch (e) { setMsg(String((e as Error)?.message ?? e)); setState('error') }
    })()
  }, [])
  useEffect(() => { if (state !== 'load') requestAnimationFrame(() => (window as unknown as { roekReady?: () => void }).roekReady?.()) }, [state])
  if (state === 'error') return <div className="page"><Mark size={44} /><h1 className="h2 mt-6">Der Speicher ist nicht erreichbar.</h1><p className="sub mt-2">Im privaten Modus oder bei vollem Speicher blockiert der Browser den Zugriff. Öffne RØK in einem normalen Fenster und versuche es erneut.</p><p className="mono text-[12px] dim mt-4">{msg}</p><Btn className="mt-6" onClick={() => location.reload()}>Neu laden</Btn></div>
  return state === 'ok' ? <DataProvider fallback={null}><Shell /></DataProvider> : null
}
