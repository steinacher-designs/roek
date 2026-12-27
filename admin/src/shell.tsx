import { useEffect, useState } from 'react'
import { Activity, BarChart3, BookOpen, Dumbbell, LayoutDashboard, LogOut, Menu, MessageSquare, PanelLeft, Send, Settings, GalleryVerticalEnd, ShieldCheck, ToggleRight, Users } from 'lucide-react'
import { Mark, Wordmark } from '../../src/ui/brand'
import { leave, me } from './api'
import { may, route, useApi, useStore, Void } from './ui'
import { Overview } from './overview'
import { Analytics, Trainings } from './analytics'
import { UsersPage } from './users'
import { FeedbackPage } from './feedback'
import { Messages } from './messages'
import { Content } from './content'
import { Flags } from './flags'
import { StudioPage } from './studio'
import { Privacy } from './privacy'
import { System } from './system'
import { SettingsPage } from './settings'

const NAV = [['', 'Übersicht', LayoutDashboard, 1, Overview], ['nutzer', 'Nutzer', Users, 2, UsersPage], ['analysen', 'Analysen', BarChart3, 1, Analytics], ['trainings', 'Trainings', Dumbbell, 1, Trainings], ['feedback', 'Feedback', MessageSquare, 2, FeedbackPage], ['nachrichten', 'Nachrichten', Send, 2, Messages], ['inhalte', 'Inhalte', BookOpen, 1, Content], ['studio', 'Studio', GalleryVerticalEnd, 2, StudioPage], ['funktionen', 'Funktionen', ToggleRight, 1, Flags], ['datenschutz', 'Datenschutz', ShieldCheck, 2, Privacy], ['system', 'System', Activity, 1, System], ['einstellungen', 'Einstellungen', Settings, 1, SettingsPage]] as const
const get = () => { try { return localStorage.getItem('roek-admin-slim') === '1' } catch { return false } }
export function Shell() {
  const r = useStore(route); const u = useStore(me); const [open, setOpen] = useState(false); const [slim, setSlim] = useState(get); const at = r.split('/')[0]; const cur = NAV.find(n => n[0] === at) ?? NAV[0]
  useEffect(() => { setOpen(false); document.title = `${cur[1]}, RØK Admin` }, [r])
  useEffect(() => { if (!open) return; const f = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }; addEventListener('keydown', f); return () => removeEventListener('keydown', f) }, [open])
  if (!u) return null; const Page = cur[4]
  return <div className="shell" data-slim={slim || undefined}>
    <div className="bar"><button className="btn icon bare" aria-label="Menü" aria-expanded={open} onClick={() => setOpen(true)}><Menu size={20} strokeWidth={1.6} /></button><span className="font-medium">{cur[1]}</span></div>
    {open && <div className="veil" onClick={() => setOpen(false)} />}
    <nav className="side" data-open={open || undefined} aria-label="Bereiche">
      <div className="h-9 mb-5 px-[11px] flex items-center gap-3">{slim && !open ? <Mark size={19} /> : <><Wordmark height={17} /><span className="sub">Admin</span></>}</div>
      <div className="grid gap-0.5 overflow-y-auto">{NAV.filter(n => may(n[3])).map(([k, l, I]) => <a key={k} href={`#/${k}`} title={slim ? l : undefined} aria-current={cur[0] === k ? 'page' : undefined}><I size={17} strokeWidth={1.6} /><span>{l}</span>{k === 'feedback' && <Fresh />}</a>)}</div>
      <div className="mt-auto pt-3 grid gap-0.5"><button className="item max-[900px]:!hidden" onClick={() => { setSlim(!slim); try { localStorage.setItem('roek-admin-slim', slim ? '0' : '1') } catch { /* gesperrt */ } }} title={slim ? 'Leiste öffnen' : undefined}><PanelLeft size={17} strokeWidth={1.6} /><span>Leiste einklappen</span></button><button className="item" onClick={() => void leave()} title={slim ? 'Abmelden' : undefined}><LogOut size={17} strokeWidth={1.6} /><span>Abmelden</span></button><span className="sub px-[11px] pt-2 truncate">{u.mail}</span></div>
    </nav>
    <main className="page" key={cur[0]}>{may(cur[3]) ? <Page /> : <Void>Für diesen Bereich reicht deine Rolle nicht.</Void>}</main>
  </div>
}
function Fresh() { const { data } = useApi<{ rows: { status: string; archived: boolean }[] }>('feedback', {}, 120e3); const n = data?.rows.filter(x => x.status === 'new' && !x.archived).length; return n ? <span className="tag" aria-label={`${n} neu`}>{n}</span> : null }
