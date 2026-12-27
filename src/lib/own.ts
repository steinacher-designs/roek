import type { Settings } from './types'
import { db, patchSettings, wipe } from './db'
import { dayKey, plural } from './format'
import { download, makeBackup } from './backup'
import { active } from './active'
import { call, forgetStrava, getClient } from './cloud'
import { ask, go } from '../ui/store'

/** Alles als eine Datei, samt Verlauf der Einwilligungen */
export async function exportAll() { download(`RØK Sicherung ${dayKey()}.json`, JSON.stringify(await makeBackup()), 'application/json'); await db.meta.put({ id: 'lastBackup', value: Date.now() }) }
export async function eraseDevice() {
  const n = (await db.sessions.where('status').equals('done').count()) + (await db.activities.count())
  const r = await ask({ title: 'Alle Daten auf diesem Gerät löschen?', text: `${plural(n, 'Einheit', 'Einheiten')}, Vorlagen, Pläne und Einstellungen werden unwiderruflich entfernt. Gesicherte Daten in deinem Konto bleiben bestehen.`, actions: [{ label: 'Zuerst sichern', value: 'b', kind: 'main' }, { label: 'Endgültig löschen', value: 'y', kind: 'rust' }, { label: 'Abbrechen', value: 'x', kind: 'soft' }] })
  if (r === 'b') await exportAll(); if (r !== 'y') return
  if (active.get()) await active.discard(); await wipe(); go('/', true); location.reload()
}
/** Konto, Sicherung, Einwilligungen auf dem Server und Verbindungen entfernen. Gibt false zurück, wenn abgebrochen wurde. */
export async function eraseAccount(s: Settings, begin?: () => void): Promise<boolean> {
  if ((await ask({ title: 'Konto löschen?', text: 'Alle online gesicherten Daten und die Verbindungen zu Garmin und Strava werden unwiderruflich entfernt. Auf diesem Gerät bleibt alles erhalten, außer den Aktivitäten von Strava.', actions: [{ label: 'Konto endgültig löschen', value: 'y', kind: 'rust' }, { label: 'Abbrechen', value: 'n', kind: 'soft' }] })) !== 'y') return false
  begin?.(); if ((await db.meta.get('on:strava'))?.value) await call(s, 'strava', { action: 'disconnect' }).catch(() => {}); await forgetStrava(); await call(s, 'account', { action: 'delete', confirm: 'LÖSCHEN' }); await (await getClient(s))!.auth.signOut({ scope: 'local' })
  await db.meta.bulkDelete((await db.meta.toCollection().primaryKeys()).filter(k => /^(sync:|on:|last|studio:(net|feed|col))/.test(String(k))))
  if (s.studio?.community) { await patchSettings({ studio: { ...s.studio, community: false, activity: 'off' } }); await db.programs.toCollection().modify(p => { p.pub = null }) } return true
}
