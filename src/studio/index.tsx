import './studio.css'
import { lazy, Suspense, useEffect } from 'react'
import { useStore } from '../ui/store'
import { log } from '../lib/consent'
import { loadDrops } from './drops'
import { refresh } from './net'
import { socialOn, studioOn, useStudio } from './store'
import StudioHome from './Home'
import Detail, { FromLink } from './Detail'
import { ColView, Library } from './Library'
import SearchView from './Search'
import DropsView from './Drops'
import Setup from './Setup'

const Editor = lazy(() => import('./Editor')); const Remix = lazy(() => import('./Remix')); const S = () => import('./Social')
const Friends = lazy(() => S().then(m => ({ default: m.Friends }))); const ProfileView = lazy(() => S().then(m => ({ default: m.ProfileView }))); const MeEdit = lazy(() => S().then(m => ({ default: m.MeEdit }))); const SharedCol = lazy(() => S().then(m => ({ default: m.SharedCol })))

/** Alle Seiten von RØK STUDIO. Wird erst geladen, wenn die Erweiterung eingeschaltet ist. */
export default function Studio({ page, id, x }: { page: string; id: string; x: string }) {
  useStore(log); const s = useStudio(); const st = s.d.settings; const on = studioOn(st); const soc = socialOn(st)
  useEffect(() => { if (!on) return; void loadDrops(st); if (soc) void refresh(st) }, [on, soc]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!on || page === 'einstellungen') return <Setup s={s} />; if (!s.ready) return <div className="page" />
  const net = page === 'freunde' || page === 'profil' || page === 'gemeinsam'
  return <Suspense fallback={<div className="page" />}>{net && !soc ? <Setup s={s} />
    : page === 'suche' ? <SearchView s={s} /> : page === 'bibliothek' ? <Library s={s} /> : page === 'drops' ? <DropsView s={s} />
    : page === 'p' ? x === 'remix' ? <Remix key={id} s={s} id={id} /> : <Detail key={id} s={s} id={id} /> : page === 'neu' ? <Remix s={s} id="" /> : page === 'link' ? <FromLink s={s} data={id} />
    : page === 'cover' ? <Editor key={id} s={s} id={id} /> : page === 'c' ? <ColView key={id} s={s} id={id} />
    : page === 'freunde' ? <Friends s={s} /> : page === 'profil' ? id === 'ich' ? <MeEdit s={s} /> : <ProfileView key={id} s={s} id={id} /> : page === 'gemeinsam' ? <SharedCol key={id} s={s} id={id} /> : <StudioHome s={s} />}</Suspense>
}
