import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { DEMO } from './ui/store'
import { startUpdates, takeOnStart } from './lib/update'

async function boot() {
  // Manche Vorschaurahmen sperren IndexedDB. Die Demo weicht dann auf den Arbeitsspeicher aus.
  if (import.meta.env.VITE_DEMO === '1') { try { await new Promise<void>((ok, no) => { const r = indexedDB.open('probe'); r.onsuccess = () => { r.result.close(); indexedDB.deleteDatabase('probe'); ok() }; r.onerror = () => no(r.error); setTimeout(() => no(new Error('timeout')), 3000) }) } catch { const f = await import('fake-indexeddb'); const Dexie = (await import('dexie')).default; Dexie.dependencies.indexedDB = f.indexedDB as never; Dexie.dependencies.IDBKeyRange = f.IDBKeyRange as never } }
  if (await takeOnStart()) return
  const { default: App } = await import('./App')
  createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
  void startUpdates()
}
// iOS zeigt den gedrückten Zustand nur, wenn die Seite auf Berührungen hört
document.addEventListener('touchstart', () => {}, { passive: true })
// Fokusrahmen nur bei Bedienung mit der Tastatur
const root = document.documentElement
addEventListener('keydown', e => { if (e.key === 'Tab') root.dataset.keys = '' }, true); addEventListener('pointerdown', () => { delete root.dataset.keys }, true)
// Bildschirmtastatur: Auswahlfenster stehen darüber statt dahinter
const vv = window.visualViewport
if (vv) { let last = ''
  // iOS schiebt beim Tippen den sichtbaren Ausschnitt nach oben, deshalb zählt auch dessen Lage
  const fit = () => { const on = innerHeight - vv.height > 120 && vv.scale < 1.01; const kb = on ? Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop)) : 0; const k = on ? `${kb}|${Math.round(vv.height)}` : ''; if (k === last) return; last = k; if (on) { root.style.setProperty('--kb', `${kb}px`); root.style.setProperty('--vh', `${Math.round(vv.height)}px`) } else { root.style.removeProperty('--kb'); root.style.removeProperty('--vh') } }
  vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit) }
void boot()
// Texterkennung in Ruhe nachladen, sobald die App steht
if (!DEMO && import.meta.env.PROD) setTimeout(() => { if (navigator.onLine && !(navigator as { connection?: { saveData?: boolean } }).connection?.saveData) void import('./lib/scan/ocr').then(o => o.keepOffline()).catch(() => {}) }, 8000)
