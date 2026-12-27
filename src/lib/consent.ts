import { store } from './signal'
import { AUTH, db, patchSettings } from './db'
import { ask, privacy, setPrivacy } from './remote'
import { consent } from './usage'

/* Einwilligungen. Jede Entscheidung ist ein eigener Eintrag mit Kennung, Version, Zeitpunkt und Kategorien und wird nie überschrieben.
   Was gilt, ergibt sich aus dem jeweils jüngsten Eintrag. Ohne gültiges Ja gilt überall Nein. */
export type Cat = 'stats' | 'reports' | 'training' | 'health' | 'food' | 'extra'
/** Fassung der Datenschutzerklärung */
export const POLICY = '1.2'
/** Ändert sich der Zweck einer Kategorie wesentlich, steigt nur ihre Nummer. Gefragt wird dann nur nach dieser. */
export const VERSION: Record<Cat, number> = { stats: 1, reports: 1, training: 1, health: 1, food: 1, extra: 1 }
export const CATS = Object.keys(VERSION) as Cat[]
export const NAME: Record<Cat, string> = { stats: 'Nutzungsstatistik und Produktverbesserung', reports: 'Fehlerberichte und Diagnosedaten', training: 'Persönliche Trainingsempfehlungen', health: 'Gesundheits- und Regenerationsdaten', food: 'Persönliche Ernährungsempfehlungen', extra: 'Zusätzliche Angaben zu deinem Konto' }
export interface Entry { id: string; at: number; policy: string; how: 'all' | 'min' | 'own' | 'old'; cats: Partial<Record<Cat, { on: boolean; v: number }>> }
export type Picks = Partial<Record<Cat, boolean>>
const KEY = 'consent'; const DEMO = import.meta.env.VITE_DEMO === '1'
export const log = store<Entry[]>([])
const sorted = (l: Entry[]) => [...l].sort((a, b) => a.at - b.at || a.id.localeCompare(b.id))
export const current = (l = log.get()) => { const m: Partial<Record<Cat, { on: boolean; v: number; at: number }>> = {}; for (const e of l) for (const c of CATS) if (e.cats[c]) m[c] = { ...e.cats[c], at: e.at }; return m }
export const allows = (c: Cat, l = log.get()) => { const x = current(l)[c]; return !!x?.on && x.v === VERSION[c] }
/** Einzige Stelle, die entscheidet, ob eine Verarbeitung stattfinden darf */
export const may = (c: Cat) => DEMO || allows(c)
/** Noch nie oder für eine ältere Fassung entschieden */
export const missing = (l = log.get()): Cat[] => (DEMO ? [] : CATS.filter(c => current(l)[c]?.v !== VERSION[c]))
const save = async (l: Entry[]) => { log.set(l); await db.meta.put({ id: KEY, value: l }) }

/** Beim Start. Frühere Antworten zu Statistik und ADAPT gelten weiter. */
export async function loadConsent() {
  if (DEMO) return; const old = (await db.meta.get(KEY))?.value as Entry[] | undefined
  if (old) log.set(old); else {
    const l: Entry[] = []; const p = privacy.get(); const a = (await db.settings.get('main'))?.adapt?.at; const add = (at: number, cats: Entry['cats']) => l.push({ id: crypto.randomUUID(), at, policy: '0', how: 'old', cats })
    if (p.asked) add(p.asked, { stats: { on: p.stats, v: 1 }, reports: { on: p.reports, v: 1 } }); if (a) add(a, { training: { on: true, v: 1 }, health: { on: true, v: 1 } })
    if (l.length) await save(sorted(l))
  }
  // Ohne gültige Zustimmung ruht die Erfassung, noch bevor das erste Ereignis entstehen könnte
  const p = privacy.get(); const stats = allows('stats'); const reports = allows('reports'); if (p.stats !== stats || p.reports !== reports) await setPrivacy({ stats, reports })
}
/** Was sich durch neue Einträge ändert, sofort umsetzen. Ein Ja schaltet keine Erweiterung ein, ein Nein beendet, was darauf beruht. */
async function apply(before: Entry[], after: Entry[]) {
  const was = current(before); const now = current(after); const diff = CATS.filter(c => now[c] && (now[c].on !== was[c]?.on || now[c].v !== was[c]?.v)); const off = (c: Cat) => diff.includes(c) && !now[c]!.on
  if (diff.includes('stats') || diff.includes('reports')) await consent({ stats: allows('stats', after), reports: allows('reports', after) })
  const s = await db.settings.get('main'); if (!s) return
  if ((off('training') || off('health')) && s.adapt?.at) { if (s.adapt.remind) try { await (await import('./remind')).remind(s, null) } catch { /* ohne Verbindung verfällt sie auf dem Server */ } await patchSettings({ adapt: { ...s.adapt, at: 0, remind: null }, ext: { ...s.ext, adapt: false } }) }
  if (off('food') && s.fuel?.parts.after) { const x = (await db.settings.get('main'))!; await patchSettings({ fuel: { ...x.fuel!, parts: { ...x.fuel!.parts, after: false } } }) }
}
export async function decide(p: Picks, how: Entry['how'] = 'own') {
  const old = log.get(); const cur = current(old); const cats: Entry['cats'] = {}
  for (const c of CATS) if (p[c] != null && (cur[c]?.on !== p[c] || cur[c]?.v !== VERSION[c])) cats[c] = { on: p[c], v: VERSION[c] }
  if (!Object.keys(cats).length) return
  const next = sorted([...old, { id: crypto.randomUUID(), at: Math.max(Date.now(), (old[old.length - 1]?.at ?? 0) + 1), policy: POLICY, how, cats }]); await save(next); await apply(old, next); void syncConsent()
}
const signedIn = () => { try { return !!localStorage.getItem(AUTH) } catch { return false } }
let busy: Promise<void> | null = null; let again = false
/** Mit Konto gilt auf allen Geräten die jüngste Entscheidung. Ohne Konto verlässt sie das Gerät nicht. */
export function syncConsent(): Promise<void> {
  if (busy) { again = true; return busy }
  if (DEMO || !signedIn() || !navigator.onLine) return Promise.resolve()
  busy = (async () => {
    try {
      const s = (await db.settings.get('main'))!; const got = await ask<Entry[]>(s, '/rest/v1/rpc/consent_sync', { p: { log: log.get().slice(-500) } }); if (!Array.isArray(got)) return
      const old = log.get(); const m = new Map([...old, ...got].map(e => [e.id, e])); const next = sorted([...m.values()]); if (JSON.stringify(next) !== JSON.stringify(old)) { await save(next); await apply(old, next) }
    } catch { /* wird beim nächsten Abgleich nachgeholt */ }
  })().finally(() => { busy = null; if (again) { again = false; void syncConsent() } })
  return busy
}
