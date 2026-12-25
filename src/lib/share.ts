import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate'
import type { Exercise, Sport, Template } from './types'
import { EQUIPMENT, KINDS, MUSCLES } from '../data/exercises'
import { planOf, type PlanEx } from './social'
import { appUrl } from './cloud'

/* Vorlage als Link. Der ganze Inhalt steckt im Link selbst, auf einem Server liegt nichts. Gewichte und Notizen bleiben draußen. */
export interface Shared { name: string; desc: string; color: string; sport: Sport; muscles: string[]; plan: PlanEx[] }
const b64 = (b: Uint8Array) => { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') }
export const encode = (t: Template, ex: Map<string, Exercise>) => b64(deflateSync(strToU8(JSON.stringify({ v: 1, n: t.name, d: t.desc, c: t.color, s: t.sport, m: t.muscles, p: planOf(t, ex) })), { level: 9 }))
export const shareUrl = (t: Template, ex: Map<string, Exercise>) => `${appUrl().split('?')[0]}#/teilen/${encode(t, ex)}`
const str = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : ''); const int = (v: unknown, max: number) => { const n = Math.round(Number(v)); return n > 0 && n <= max ? n : undefined }
/** Fremde Daten streng prüfen, nur Bekanntes übernehmen */
export function decode(text: string): Shared {
  const m = text.trim().match(/(?:teilen\/)?([A-Za-z0-9_-]{20,20000})$/); let j: Record<string, unknown>
  try { const raw = Uint8Array.from(atob(m![1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)); j = JSON.parse(strFromU8(inflateSync(raw, { out: new Uint8Array(400000) }))) } catch { throw new Error('Dieser Link enthält keine RØK-Vorlage.') }
  if (j.v !== 1 || !Array.isArray(j.p)) throw new Error('Dieser Link enthält keine RØK-Vorlage.')
  const plan = (j.p as Record<string, unknown>[]).slice(0, 40).map(e => ({ id: str(e.id, 60), name: str(e.name, 80) || 'Übung', en: str(e.en, 80), kind: KINDS.some(k => k.id === e.kind) ? e.kind as PlanEx['kind'] : 'weight', unilateral: !!e.unilateral, primary: (MUSCLES as readonly string[]).includes(e.primary as string) ? e.primary as string : MUSCLES[0], secondary: (Array.isArray(e.secondary) ? e.secondary : []).filter(x => (MUSCLES as readonly string[]).includes(x)), equipment: (EQUIPMENT as readonly string[]).includes(e.equipment as string) ? e.equipment as string : 'Sonstiges', superset: e.superset ? str(e.superset, 40) : null,
    sets: (Array.isArray(e.sets) ? e.sets : []).slice(0, 20).map((x: Record<string, unknown>) => ({ type: ['W', 'A', 'D', 'F', 'B'].includes(x.type as string) ? x.type as 'A' : 'A' as const, repMin: int(x.repMin, 200), repMax: int(x.repMax, 200), time: int(x.time, 36000), dist: int(x.dist, 100000) })) }))
  return { name: str(j.n, 60) || 'Training', desc: str(j.d, 160), color: /^#[0-9a-f]{6}$/i.test(str(j.c, 7)) ? str(j.c, 7) : '#7C7466', sport: ['strength', 'run', 'ride', 'other'].includes(j.s as string) ? j.s as Sport : 'strength', muscles: (Array.isArray(j.m) ? j.m : []).filter(x => (MUSCLES as readonly string[]).includes(x)), plan }
}
