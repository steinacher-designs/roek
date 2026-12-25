import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import './index.css'
import { DEMO, toasts } from './ui/store'

async function boot() {
  // Manche Vorschaurahmen sperren IndexedDB. Die Demo weicht dann auf den Arbeitsspeicher aus.
  if (import.meta.env.VITE_DEMO === '1') { try { await new Promise<void>((ok, no) => { const r = indexedDB.open('probe'); r.onsuccess = () => { r.result.close(); indexedDB.deleteDatabase('probe'); ok() }; r.onerror = () => no(r.error); setTimeout(() => no(new Error('timeout')), 3000) }) } catch { const f = await import('fake-indexeddb'); const Dexie = (await import('dexie')).default; Dexie.dependencies.indexedDB = f.indexedDB as never; Dexie.dependencies.IDBKeyRange = f.IDBKeyRange as never } }
  const { default: App } = await import('./App')
  createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
}
void boot()
// Updates nie ungefragt laden: eine laufende Einheit soll nicht unterbrochen werden
if (!DEMO && 'serviceWorker' in navigator && location.protocol.startsWith('http')) { const update = registerSW({ onNeedRefresh: () => toasts.set({ id: -1, text: 'Eine neue Version ist da', label: 'Laden', undo: () => update(true) }) }) }
// Texterkennung in Ruhe nachladen, sobald die App steht
if (!DEMO && import.meta.env.PROD) setTimeout(() => { if (navigator.onLine && !(navigator as { connection?: { saveData?: boolean } }).connection?.saveData) void import('./lib/scan/ocr').then(o => o.keepOffline()).catch(() => {}) }, 8000)
