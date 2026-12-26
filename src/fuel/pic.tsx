import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, mediaUrl } from '../lib/db'
import { img } from './foods'
import type { Recipe } from './recipes'

/** Foto, leicht zurückgenommen, damit es zur App passt. Eigene Rezepte zeigen ihr eigenes Bild oder eine ruhige Fläche. */
export function Pic({ r, small, className = '', children }: { r: Pick<Recipe, 'img' | 'photo' | 'name'>; small?: boolean; className?: string; children?: React.ReactNode }) {
  const m = useLiveQuery(async () => (r.photo ? await db.media.get(r.photo) ?? null : null), [r.photo]); const [u, setU] = useState(''); useEffect(() => { if (!m) return setU(''); const x = mediaUrl(m); setU(x); return () => URL.revokeObjectURL(x) }, [m]); const [low, setLow] = useState(false); const [bad, setBad] = useState(false); useEffect(() => { setBad(false); setLow(false) }, [r.img, r.photo, u]); const src = r.photo ? u : r.img ? img(r.img, small || low) : ''
  return <span className={`relative overflow-hidden block bg-[#22251f] ${className}`}>{src && !bad && <img src={src} alt="" loading="lazy" decoding="async" draggable={false} onError={() => (!r.photo && !small && !low ? setLow(true) : setBad(true))} className="absolute inset-0 w-full h-full object-cover" style={{ filter: 'saturate(.82) brightness(.9) contrast(1.02)' }} />}{(!src || bad) && <span className="absolute inset-0 grid place-items-center text-[22px] font-medium tracking-[-.03em] text-white/30" aria-hidden>{r.name.slice(0, 1)}</span>}{children}</span>
}
