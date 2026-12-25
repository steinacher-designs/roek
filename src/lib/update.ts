import { store } from '../ui/store'
import { MIRROR } from './db'

/* App-Updates. Betroffen sind ausschließlich App-Dateien im Cache. Trainingsdaten liegen in IndexedDB und werden hier nie angefasst. */
export type UpState = 'idle' | 'checking' | 'loading' | 'ready' | 'current' | 'offline' | 'failed' | 'applying' | 'none'
export const up = store<{ state: UpState; checked: number | null; later: boolean }>({ state: 'idle', checked: null, later: false })
const LAST = `${MIRROR.replace('-live', '')}-update`
const GUARD = `${LAST}-reload`
const EVERY = 30 * 60e3
const set = (p: Partial<ReturnType<typeof up.get>>) => up.set({ ...up.get(), ...p })
const DEMO = import.meta.env.VITE_DEMO === '1'
export const supported = !DEMO && import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol.startsWith('http')
const read = (s: Storage, k: string) => { try { return Number(s.getItem(k)) || null } catch { return null } }
const write = (s: Storage, k: string) => { try { s.setItem(k, String(Date.now())) } catch { /* gesperrt */ } }

let reg: ServiceWorkerRegistration | null = null
let applying = false
/** Der Service Worker hat gewechselt, diese Ansicht läuft aber noch mit der vorigen Version */
let stale = false
let touched = false
if (supported) {
  const f = () => { touched = true }; addEventListener('pointerdown', f, { once: true, capture: true }); addEventListener('keydown', f, { once: true, capture: true })
  let had = !!navigator.serviceWorker.controller
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (applying) return; if (!had) { had = true; return } outdated() })
}
/** Noch nichts berührt: gleich neu laden. Sonst nur den Hinweis zeigen. */
function outdated() { stale = true; if (!touched && !training() && mayReload()) reload(); else set({ state: 'ready' }) }
/** Gehört der Cache des aktiven Service Workers zu einer anderen Version als diese Ansicht? */
async function differs() { const k = (await caches.keys()).filter(x => /^roek-.*-precache-/.test(x) && x.endsWith(new URL('./', location.href.split('#')[0]).href.split('?')[0])); return k.length > 0 && !k.some(x => x.startsWith(`roek-${__APP_VERSION__}-`)) }

const training = () => { try { return !!localStorage.getItem(MIRROR) } catch { return false } }
/** Höchstens ein Neuladen je Minute, damit nie eine Schleife entsteht */
const mayReload = () => Date.now() - (read(sessionStorage, GUARD) ?? 0) > 60e3
function reload() { write(sessionStorage, GUARD); location.reload() }

/** Wartende Version übernehmen und genau einmal neu laden */
function take(w: ServiceWorker): Promise<boolean> {
  return new Promise(done => {
    applying = true; const t = setTimeout(() => { applying = false; done(false) }, 8000)
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!applying) return; clearTimeout(t); done(true); reload() }, { once: true })
    w.postMessage({ type: 'SKIP_WAITING' })
  })
}
/** Beim Start, bevor etwas zu sehen ist: eine fertig geladene Version übernehmen. Ein laufendes Training geht immer vor. */
export async function takeOnStart(): Promise<boolean> {
  if (!supported || training() || !mayReload()) return false
  try {
    const r = await Promise.race([navigator.serviceWorker.getRegistration('./'), new Promise<undefined>(ok => setTimeout(ok, 2500))])
    return r?.waiting && r.active ? await take(r.waiting) : false
  } catch { return false }
}
export async function apply() {
  if (training()) return
  if (stale && !reg?.waiting) { set({ state: 'applying' }); return location.reload() }
  const w = reg?.waiting; if (!w) return void check(true)
  set({ state: 'applying' }); if (!(await take(w))) set({ state: 'failed' })
}
/** Eine gefundene Version bis zum fertigen Download begleiten. Schlägt er fehl, läuft die bisherige einfach weiter. */
const seen = new WeakSet<ServiceWorker>()
function follow(w: ServiceWorker) {
  if (seen.has(w)) return; seen.add(w)
  const f = () => { if (w.state === 'installed') set({ state: navigator.serviceWorker.controller ? 'ready' : 'current' }); else if (w.state === 'activated') { if (!applying && !stale) set({ state: 'current' }) } else if (w.state === 'redundant' && !reg?.waiting) set({ state: 'failed' }) }
  if (navigator.serviceWorker.controller && w.state === 'installing') set({ state: 'loading' }); w.addEventListener('statechange', f); f()
}
export async function check(manual = false) {
  if (!supported) return set({ state: 'none' })
  if (up.get().state === 'checking' || up.get().state === 'applying') return
  if (reg?.waiting || stale) return set({ state: 'ready' })
  // Die allererste Installation ist kein Update
  if (reg?.installing) { follow(reg.installing); return navigator.serviceWorker.controller ? set({ state: 'loading' }) : manual ? set({ state: 'current' }) : undefined }
  if (!navigator.onLine) return manual ? set({ state: 'offline' }) : undefined
  if (!reg) return manual ? set({ state: 'failed' }) : undefined
  set({ state: 'checking' })
  try {
    await reg.update(); write(localStorage, LAST); set({ checked: Date.now() })
    if (reg.waiting) set({ state: 'ready' }); else if (reg.installing) follow(reg.installing); else if (await differs()) outdated(); else if (up.get().state === 'checking') set({ state: 'current' })
  } catch { set({ state: navigator.onLine ? 'failed' : 'offline' }) }
}
export async function startUpdates() {
  if (!supported) return
  set({ checked: read(localStorage, LAST) })
  // Fehlt nach einem Update ein alter Baustein, hilft einmal neu laden. Eingaben im Training sind da längst gespeichert.
  addEventListener('vite:preloadError', e => { if (navigator.onLine && mayReload()) { e.preventDefault(); reload() } })
  try {
    // „none“: Die Datei des Service Workers kommt immer frisch vom Server, nie aus dem Zwischenspeicher des Browsers
    reg = await navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' })
  } catch { return }
  if (!reg) return
  if (reg.waiting && navigator.serviceWorker.controller) {
    // Beim Start nicht rechtzeitig übernommen und noch nichts berührt: jetzt nachholen
    if (!touched && !training() && mayReload() && (await take(reg.waiting))) return
    set({ state: 'ready' })
  }
  if (reg.installing) follow(reg.installing)
  reg.addEventListener('updatefound', () => { if (reg?.installing) follow(reg.installing) })
  setTimeout(() => void check(), 3000)
  // iOS lädt die App beim Zurückkehren nicht neu, deshalb hier nachsehen
  const again = () => { if (!document.hidden && Date.now() - (up.get().checked ?? 0) > EVERY) void check() }
  document.addEventListener('visibilitychange', again); addEventListener('online', again); addEventListener('pageshow', again)
}
