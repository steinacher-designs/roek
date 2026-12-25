import raw from '../data/demo.json'
import { db, patchSettings } from './db'
import { restoreBackup, type Backup } from './backup'
import { go } from '../ui/store'
import { addDays, dayKey, diffDays, weekStart } from './format'
import { materialize } from './plan'

/** Beispieldaten für die Vorschau, um ganze Wochen auf heute verschoben. In der normalen App nicht enthalten. */
export async function seedDemo() {
  if (await db.meta.get('demo')) return
  const today = dayKey(); const shift = diffDays(weekStart(today), '2026-12-21'); const ms = shift * 864e5
  const b = structuredClone(raw) as unknown as Backup; const t = b.tables as Record<string, { [k: string]: unknown }[]>
  t.sessions = t.sessions.map(s => ({ ...s, startedAt: (s.startedAt as number) + ms, endedAt: (s.endedAt as number) + ms, exercises: (s.exercises as { sets: { doneAt: number }[] }[]).map(e => ({ ...e, sets: e.sets.map(x => ({ ...x, doneAt: x.doneAt + ms })) })) })).filter(s => dayKey(s.startedAt) <= today)
  t.activities = t.activities.map(a => { const day = addDays(a.day as string, shift); return { ...a, startedAt: (a.startedAt as number) + ms, day } }).filter(a => a.day <= today)
  t.body = t.body.map(x => { const date = addDays(x.date as string, shift); return { ...x, id: `${x.key}:${date}`, date } }).filter(x => x.date <= today)
  t.recurring = t.recurring.map(r => ({ ...r, from: addDays(r.from as string, shift) }))
  await restoreBackup(b, 'merge'); await db.exercises.update('bankdruecken', { refManual: 100, warmup: { enabled: true, round: true, auto: true, steps: [{ pct: 30, reps: 12, rest: 60 }, { pct: 60, reps: 8, rest: 60 }] } })
  await db.templates.update('tpl-push', { warmId: 'rt-push' }); await db.templates.update('tpl-legs', { warmId: 'rt-legs', coolId: 'rt-cool-lower' }); await db.locations.update('loc-gym', { setup: { beinpresse: 'Rückenlehne 3', beinstrecker: 'Sitzhöhe 4', 'kh-schraegbank': 'Bank auf Stufe 2' } })
  await patchSettings({ onboarded: true, name: 'Max', goal: 'Hybrid', experience: 'Fortgeschritten', daysPerWeek: 6, prefDays: [0, 1, 2, 3, 4, 5] }); await materialize(weekStart(today), addDays(weekStart(today), 6)); await (await import('./data')).checkAwards(); await db.meta.put({ id: 'demo', value: Date.now() })
}
/** Link mit ?duo: Erweiterungen einschalten und gleich zum Testpartner */
export async function openDuo() { const s = await db.settings.get('main'); if (s) await patchSettings({ ext: { ...s.ext, duo: true, battle: true, foryou: true } }); go('/duo') }
