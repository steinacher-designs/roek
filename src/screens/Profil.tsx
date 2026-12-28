import { Award, Bell, Blocks, Cloud, Database, Dumbbell, Images, Inbox, Info, LayoutList, MapPin, MessageSquare, Palette, Plane, Ruler, ShieldCheck, SlidersHorizontal, Thermometer } from 'lucide-react'
import { useState } from 'react'
import { useData } from '../lib/data'
import { useActive } from '../lib/active'
import { doneSessions } from '../lib/stats'
import { hm, kg, num, dayKey } from '../lib/format'
import { Header, Page, Row, Rows, Section } from '../ui/kit'
import { up } from '../lib/update'
import { mark, unread } from '../lib/news'
import { DEMO, go, useStore } from '../ui/store'
import { remote, seen } from '../lib/remote'
import { Wordmark } from '../ui/brand'
import { AvatarSheet, MyAvatar } from '../ui/avatar'
import { BGS } from './SettingsView'

const I = { size: 18, strokeWidth: 1.6 }
export default function Profil() {
  const [pic, setPic] = useState(false); const d = useData(); const s = d.settings; const live = !!useActive(); const u = useStore(up); const r = useStore(remote); const sn = useStore(seen); const fresh = r.messages.filter(m => !sn.includes(m.id)).length; const n = doneSessions(d.sessions).length + d.activities.length; const time = [...d.sessions, ...d.activities].reduce((a, x) => a + x.duration, 0); const first = Math.min(...d.sessions.map(x => x.startedAt), ...d.activities.map(x => x.startedAt)); const br = d.breaks.find(b => b.to >= dayKey())
  return <Page docked={live}><Header left={null} title={<span className="text-[23px] tracking-[-.035em]">Profil.</span>} right={<button className="pill press" aria-label="Auszeichnungen" onClick={() => go('/auszeichnungen')}><Award size={19} strokeWidth={1.6} /></button>} />
    <div className="flex items-center gap-4 mt-2 mb-6"><button className="press rounded-full shrink-0" aria-label="Profilbild ändern" onClick={() => setPic(true)}><MyAvatar size={84} /></button><button className="press flex-1 min-w-0 text-left min-h-[60px]" onClick={() => go('/einstellungen/person')}><span className="block text-[29px] leading-tight font-medium tracking-[-.04em]">{s.name || 'Dein Profil'}</span><span className="sub block">{[s.goal, d.bodyWeight ? kg(d.bodyWeight) : null, s.height ? `${s.height} cm` : null].filter(Boolean).join(', ')}</span></button></div>{pic && <AvatarSheet onClose={() => setPic(false)} />}
    {n > 0 && <div className="grid grid-cols-3 gap-4 mb-7 px-1">{[[num(n, 0), 'Einheiten'], [hm(time), 'Stunden'], [num(d.awards.length, 0), 'Auszeichnungen']].map(([a, b]) => <div key={b}><div className="text-[27px] leading-none font-medium tracking-[-.04em]">{a}</div><div className="sub mt-1.5">{b}</div></div>)}</div>}
    <Rows><Row icon={<Ruler {...I} />} label="Körperwerte" onClick={() => go('/analyse/koerper')} />{s.ext.photos && <Row icon={<Images {...I} />} label="Fortschrittsfotos" onClick={() => go('/fotos')} />}<Row icon={<Award {...I} />} label="Auszeichnungen und Ziele" onClick={() => go('/auszeichnungen')} /></Rows>
    <Section title="Training"><Rows><Row icon={<SlidersHorizontal {...I} />} label="Sätze, Pausen und Gewichte" onClick={() => go('/einstellungen/training')} /><Row icon={<Thermometer {...I} />} label="Aufwärm- und Prozentvorlagen" onClick={() => go('/einstellungen/aufwaermen')} /><Row icon={<MapPin {...I} />} label="Trainingsorte und Scheiben" value={d.location?.name} chevron onClick={() => go('/einstellungen/orte')} /><Row icon={<Plane {...I} />} label="Trainingspausen" value={br ? 'geplant' : undefined} chevron onClick={() => go('/einstellungen/pausen')} /><Row icon={<Dumbbell {...I} />} label="Übungsbibliothek" onClick={() => go('/training/uebungen')} /></Rows></Section>
    <Section title="App"><Rows><Row icon={<Palette {...I} />} label="Darstellung" value={BGS.find(b => b[0] === s.appearance.bg)?.[1]} chevron onClick={() => go('/einstellungen/design')} /><Row icon={<LayoutList {...I} />} label="Startseite anpassen" onClick={() => go('/einstellungen/start')} /><Row icon={<Blocks {...I} />} label="Erweiterungen" onClick={() => go('/einstellungen/erweiterungen')} /><Row icon={<Bell {...I} />} label="Hinweise und Erinnerungen" onClick={() => go('/einstellungen/hinweise')} /><Row icon={<Info {...I} />} label="Über RØK" dot={unread(useStore(mark))} value={u.state === 'ready' ? 'Update bereit' : __APP_VERSION__} chevron onClick={() => go('/einstellungen/updates')} /></Rows></Section>
    <Section title="Daten"><Rows><Row icon={<Cloud {...I} />} label="Verbindungen" sub="Strava, Garmin, Apple Health, Scanner" chevron onClick={() => go('/verbindungen')} /><Row icon={<Database {...I} />} label="Sichern, Export und Löschen" onClick={() => go('/einstellungen/daten')} />{!DEMO && <Row icon={<ShieldCheck {...I} />} label="Datenschutz & Datenverwaltung" onClick={() => go('/einstellungen/datenschutz')} />}</Rows></Section>
    {!DEMO && <Section title="Kontakt"><Rows>{!!r.messages.length && <Row icon={<Inbox {...I} />} label="Nachrichten" value={fresh || undefined} chevron onClick={() => go('/nachrichten')} />}<Row icon={<MessageSquare {...I} />} label="Feedback" sub="Fehler, Ideen, Wünsche" chevron onClick={() => go('/feedback')} /></Rows></Section>}
    <div className="mt-12 grid justify-items-center gap-3 opacity-55"><Wordmark height={15} /><p className="text-[12.5px] text-center">STEINACHER DESIGNS<br />Version {__APP_VERSION__}{Number.isFinite(first) ? `, dabei seit ${new Date(first).getFullYear()}` : ''}</p><p className="text-[11px]">{'für tobi <3'}</p></div></Page>
}
