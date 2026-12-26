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
  // Beispielwerte einer Uhr für ADAPT, gleichmäßig schwankend und in den letzten beiden Nächten etwas schwächer
  const wave = (i: number, a: number, b: number, c: number) => a + b * Math.sin(i * 1.7) + c * Math.sin(i * 0.41)
  for (let i = 0; i < 120; i++) { const date = addDays(today, -i); const low = i === 0 ? 1 : i === 1 ? 0.5 : i % 19 === 7 ? 0.9 : 0; for (const [key, v] of [['sleep', wave(i, 7.4, 0.45, 0.2) - 1.7 * low], ['score', wave(i, 78, 5, 3) - 17 * low], ['hrv', wave(i, 63, 4, 2) - 11 * low], ['rhr', wave(i, 50, 1.2, 0.7) + 4 * low], ['stress', wave(i, 31, 5, 2) + 9 * low], ['bb', wave(i, 83, 6, 3) - 20 * low]] as const) t.body.push({ id: `${key}:${date}`, key, date, value: Math.round(v * 10) / 10, src: 'garmin' }) }
  t.recurring = t.recurring.map(r => ({ ...r, from: addDays(r.from as string, shift) }))
  await restoreBackup(b, 'merge'); await db.exercises.update('bankdruecken', { refManual: 100, warmup: { enabled: true, round: true, auto: true, steps: [{ pct: 30, reps: 12, rest: 60 }, { pct: 60, reps: 8, rest: 60 }] } })
  await db.templates.update('tpl-push', { warmId: 'rt-push' }); await db.templates.update('tpl-legs', { warmId: 'rt-legs', coolId: 'rt-cool-lower' }); await db.locations.update('loc-gym', { setup: { beinpresse: 'Rückenlehne 3', beinstrecker: 'Sitzhöhe 4', 'kh-schraegbank': 'Bank auf Stufe 2' } })
  await patchSettings({ onboarded: true, name: 'Max', goal: 'Hybrid', experience: 'Fortgeschritten', daysPerWeek: 6, prefDays: [0, 1, 2, 3, 4, 5], ext: { duo: false, battle: false, foryou: false, photos: false, adapt: true }, adapt: { at: Date.now(), check: true, suggest: true, sleep: true, endurance: true, recovery: true, garmin: true, strava: false, remind: null } }); await materialize(weekStart(today), addDays(weekStart(today), 6)); await (await import('./data')).checkAwards(); await db.meta.bulkPut([{ id: 'demo', value: Date.now() }, { id: 'on:garmin', value: true }, { id: 'last:garmin', value: Date.now() - 38 * 6e4 }])
}
/** Link mit ?duo: Erweiterungen einschalten und gleich zum Testpartner */
export async function openDuo() { const s = await db.settings.get('main'); if (s) await patchSettings({ ext: { ...s.ext, duo: true, battle: true, foryou: true } }); go('/duo') }
