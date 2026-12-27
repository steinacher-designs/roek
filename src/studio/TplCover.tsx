import './studio.css'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { rowKey } from './cover'
import { ORIG } from './originals'
import type { CoverRow, Run } from './model'
import { tplCover } from './store'
import { CoverArt, type Art } from './ui'

/** Cover einer Trainingsvorlage: selbst gestaltet oder vom Programm, zu dem sie gehört */
export default function TplCover({ id, className = '', w }: { id: string; className?: string; w?: number }) {
  const a = useLiveQuery(async (): Promise<Art | null> => { const c: CoverRow | undefined = await db.covers.get(tplCover(id)); if (c) return { cover: c.doc, key: rowKey(c), name: c.name ?? '' }; const r: Run | undefined = await db.runs.filter(x => Object.values(x.tpl).includes(id)).first(); if (!r) return null; const o = r.cover ? await db.covers.get(r.cover) : null; if (o) return { cover: o.doc, key: rowKey(o), name: r.name }; if (r.pic) return { pic: r.pic, key: r.id, name: r.name }; const g = ORIG.get(r.ref) ?? ORIG.get(r.origin?.id ?? ''); return { cover: g?.cover, key: g?.id ?? r.id, name: r.name, sub: r.doc.desc, color: r.doc.color } }, [id])
  return a ? <CoverArt a={a} w={w} className={className} now /> : null
}
