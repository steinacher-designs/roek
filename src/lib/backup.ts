import { db, SCHEMA, SYNC_TABLES, asRemote, restricted } from './db'
import type { Session, WSet, SetType } from './types'
import { dayKey, parseNum, uid } from './format'
import { matchExercise } from './notation'
import { log } from './consent'

export interface Backup { app: 'roek'; schema: number; createdAt: string; tables: Record<string, Record<string, unknown>[]>; /** Nur zur Auskunft, wird beim Einspielen nicht übernommen */ consents?: unknown[] }
/** Schrittweise Umstellung älterer Sicherungen: MIGRATIONS[n] hebt Version n auf n + 1 */
const MIGRATIONS: Record<number, (b: Backup) => Backup> = {}

export async function makeBackup(): Promise<Backup> {
  const tables: Backup['tables'] = {}
  for (const t of SYNC_TABLES) tables[t] = (await db.table(t).toArray()).filter(r => !restricted(t, r))
  return { app: 'roek', schema: SCHEMA, createdAt: new Date().toISOString(), tables, consents: log.get() }
}
export function readBackup(text: string): Backup {
  let b: Backup
  try { b = JSON.parse(text) } catch { throw new Error('Die Datei ist kein gültiges JSON.') }
  if (b?.app !== 'roek' || typeof b.schema !== 'number' || !b.tables || typeof b.tables !== 'object') throw new Error('Das ist keine RØK-Sicherung.')
  if (b.schema > SCHEMA) throw new Error('Die Sicherung stammt aus einer neueren App-Version. Bitte zuerst RØK aktualisieren.')
  while (b.schema < SCHEMA) { const m = MIGRATIONS[b.schema]; if (!m) throw new Error(`Für Version ${b.schema} gibt es keine Umstellung.`); b = m(b) }
  for (const t of SYNC_TABLES) if (b.tables[t] && (!Array.isArray(b.tables[t]) || b.tables[t].some(r => typeof r?.id !== 'string'))) throw new Error(`Die Tabelle „${t}“ in der Sicherung ist beschädigt.`)
  return b
}
/** Wiederherstellen in einer einzigen Transaktion: Schlägt etwas fehl, bleibt der alte Stand vollständig erhalten. */
export async function restoreBackup(b: Backup, mode: 'replace' | 'merge') {
  const tabs = SYNC_TABLES.map(t => db.table(t))
  await asRemote(() => db.transaction('rw', [...tabs, db.tombstones], async () => {
    for (const t of SYNC_TABLES) {
      const rows = (b.tables[t] ?? []) as { id: string; updatedAt?: number }[]; const tb = db.table(t)
      if (mode === 'replace') { await tb.clear(); await tb.bulkPut(rows) }
      else { const old = await tb.bulkGet(rows.map(r => r.id)); await tb.bulkPut(rows.filter((r, i) => !old[i] || (r.updatedAt ?? 0) > (old[i].updatedAt ?? 0))) }
    }
    if (mode === 'replace') await db.tombstones.clear()
  }))
}

/* ---------- CSV ---------- */
const esc = (v: unknown) => { const s = v == null ? '' : typeof v === 'number' ? String(v).replace('.', ',') : String(v); const safe = /^[=+@\t\r]/.test(s) || /^-[^\d]/.test(s) ? `'${s}` : s; return /[;"\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe }
export const toCsv = (head: string[], rows: unknown[][]) => '\ufeff' + [head, ...rows].map(r => r.map(esc).join(';')).join('\r\n')
const SET_HEAD = ['Datum', 'Training', 'Übung', 'Satz', 'Satztyp', 'Gewicht kg', 'Wiederholungen', 'Zeit s', 'Distanz m', 'Prozent', 'Bezugsgewicht kg', 'Pause s', 'Zeitstempel', 'Notiz']
export const setsCsv = (sessions: Session[]) => toCsv(SET_HEAD, sessions.filter(s => s.status === 'done').sort((a, b) => a.startedAt - b.startedAt).flatMap(s => s.exercises.flatMap(e => e.sets.filter(x => x.done).map((x, i) => [dayKey(s.startedAt), s.name, e.name, i + 1, x.type, x.weight, x.reps, x.time, x.dist, x.pct, x.ref, x.restActual, x.doneAt ? new Date(x.doneAt).toISOString() : '', x.note]))))
export async function activitiesCsv() {
  const a = (await db.activities.orderBy('startedAt').toArray()).filter(x => !restricted('activities', x))
  return toCsv(['Datum', 'Sportart', 'Name', 'Distanz m', 'Dauer s', 'Bewegungszeit s', 'Ø Geschwindigkeit m/s', 'Max. Geschwindigkeit m/s', 'Ø Herzfrequenz', 'Max. Herzfrequenz', 'Höhenmeter', 'Watt', 'Frequenz', 'Kalorien', 'Quelle', 'Notiz'], a.map(x => [x.day, x.sport, x.name, x.distance, x.duration, x.moving, x.avgSpeed, x.maxSpeed, x.avgHr, x.maxHr, x.elevation, x.watts, x.cadence, x.kcal, x.source, x.notes]))
}
export async function bodyCsv() { return toCsv(['Datum', 'Messwert', 'Wert'], (await db.body.orderBy('date').toArray()).map(b => [b.date, b.key === 'weight' ? 'Körpergewicht' : b.key, b.value])) }

function parseCsv(text: string): string[][] {
  const t = text.replace(/^\ufeff/, ''); const sep = (t.split('\n')[0].match(/;/g)?.length ?? 0) >= (t.split('\n')[0].match(/,/g)?.length ?? 0) ? ';' : ','
  const rows: string[][] = []; let r: string[] = []; let c = ''; let q = false
  for (let i = 0; i < t.length; i++) { const ch = t[i]; if (q) { if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++ } else q = false } else c += ch } else if (ch === '"') q = true; else if (ch === sep) { r.push(c); c = '' } else if (ch === '\n') { r.push(c.replace(/\r$/, '')); rows.push(r); r = []; c = '' } else c += ch }
  if (c || r.length) { r.push(c.replace(/\r$/, '')); rows.push(r) }
  return rows.filter(x => x.some(y => y !== ''))
}
/** Signatur eines Trainings, um Doppelimporte zu erkennen */
export const signature = (s: Pick<Session, 'startedAt' | 'exercises'>) => `${dayKey(s.startedAt)}|${s.exercises.map(e => `${e.exerciseId}:${e.sets.filter(x => x.done).map(x => `${x.weight ?? ''}x${x.reps ?? ''}`).join(',')}`).sort().join('|')}`
export async function importSetsCsv(text: string): Promise<{ added: number; skipped: number; unknown: string[] }> {
  const rows = parseCsv(text); const h = rows[0]?.map(x => x.trim().toLowerCase()) ?? []
  const col = (...n: string[]) => h.findIndex(x => n.some(k => x.startsWith(k)))
  const c = { d: col('datum', 'date'), t: col('training', 'workout'), e: col('übung', 'exercise'), ty: col('satztyp', 'set type'), w: col('gewicht', 'weight'), r: col('wiederholungen', 'reps'), z: col('zeit s', 'seconds'), m: col('distanz'), p: col('prozent'), b: col('bezugs'), n: col('notiz', 'notes') }
  if (c.d < 0 || c.e < 0) throw new Error('Die CSV-Datei braucht mindestens die Spalten Datum und Übung.')
  const lib = await db.exercises.toArray(); const groups = new Map<string, Session>(); const unknown = new Set<string>()
  for (const r of rows.slice(1)) {
    const iso = r[c.d]?.match(/^(\d{4})-(\d{2})-(\d{2})/); const de = r[c.d]?.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/)
    const at = iso ? new Date(+iso[1], +iso[2] - 1, +iso[3], 18) : de ? new Date(+de[3], +de[2] - 1, +de[1], 18) : null
    if (!at || isNaN(at.getTime())) continue
    const nm = r[c.e]; const ex = lib.find(x => x.de === nm) ?? lib.find(x => x.id === matchExercise(nm, lib)?.id)
    if (!ex) { unknown.add(nm); continue }
    const name = (c.t >= 0 && r[c.t]) || 'Import'; const key = `${dayKey(at)}|${name}`
    let s = groups.get(key)
    if (!s) groups.set(key, (s = { id: uid(), status: 'done', sport: 'strength', name, color: '#7C7466', startedAt: at.getTime(), endedAt: at.getTime(), pausedMs: 0, duration: 0, exercises: [], source: 'csv' }))
    let e = s.exercises.find(x => x.exerciseId === ex.id)
    if (!e) s.exercises.push((e = { id: uid(), exerciseId: ex.id, name: ex.de, kind: ex.kind, unilateral: ex.unilateral, primary: ex.primary, secondary: ex.secondary, equipment: ex.equipment, sets: [] }))
    const ty = (c.ty >= 0 ? r[c.ty]?.trim().toUpperCase() : 'A') as SetType; const g = (i: number) => (i >= 0 ? parseNum(r[i]) : null)
    const set: WSet = { id: uid(), type: ['W', 'A', 'D', 'F', 'B'].includes(ty) ? ty : 'A', done: true, weight: g(c.w), reps: g(c.r), time: g(c.z), dist: g(c.m), pct: g(c.p), ref: g(c.b), note: c.n >= 0 ? r[c.n] || undefined : undefined }
    e.sets.push(set)
  }
  const have = new Set((await db.sessions.toArray()).map(signature)); const add = [...groups.values()].filter(s => !have.has(signature(s)))
  await db.sessions.bulkAdd(add)
  return { added: add.length, skipped: groups.size - add.length, unknown: [...unknown] }
}
export function download(name: string, data: string | Blob, type = 'application/octet-stream') {
  const b = typeof data === 'string' ? new Blob([data], { type }) : data
  const file = new File([b], name, { type: b.type })
  // iOS-Homescreen-Apps können nicht direkt herunterladen, dort hilft das Teilen-Menü
  if (/iPhone|iPad/.test(navigator.userAgent) && navigator.canShare?.({ files: [file] })) return void navigator.share({ files: [file] }).catch(() => {})
  const u = URL.createObjectURL(b); const a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000)
}
