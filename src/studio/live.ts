import type { Session, Settings } from '../lib/types'
import { db } from '../lib/db'
import { store } from '../lib/signal'
import { tell } from './net'
import type { Run } from './model'

/** Einheit, die ausdrücklich privat bleibt */
export const quiet = store<string | null>(null)
export async function hush(s: Settings, id: string) { quiet.set(id); await db.meta.put({ id: 'studio:quiet', value: id }); await tell(s, false, undefined, true) }
export const loadQuiet = async () => { quiet.set(((await db.meta.get('studio:quiet'))?.value as string | undefined) ?? null) }
/** Was andere sehen dürfen: Name des Programms und der Einheit, sonst nur „Training“ */
export const shown = (x: Pick<Session, 'templateId' | 'name' | 'flow'>, runs: Run[]) => { const r = runs.find(q => x.templateId && Object.values(q.tpl).includes(x.templateId)); const day = r?.doc.days.find(d => r.tpl[d.id] === x.templateId); return r && day ? { ref: r.ref, program: r.name, unit: day.name } : { ref: null, program: 'Training', unit: x.flow?.role === 'mob' ? 'Mobility' : 'Krafttraining' } }
