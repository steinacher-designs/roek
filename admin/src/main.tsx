import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './style.css'
import { boot, stage } from './api'
import { toastS, useStore } from './ui'
import { Login } from './login'
import { Shell } from './shell'
function Root() { const s = useStore(stage); const t = useStore(toastS); return <>{s === 'in' ? <Shell /> : s === 'load' ? null : <Login key={s} stage={s} />}{t && <div className="toast" role="status">{t}</div>}</> }
createRoot(document.getElementById('root')!).render(<StrictMode><Root /></StrictMode>)
void boot()
if ('serviceWorker' in navigator && import.meta.env.PROD) void navigator.serviceWorker.register('./sw.js').catch(() => {})
