import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db, wipe } from '../src/lib/db'
import { apply, type Item } from '../src/lib/content'
import { LIBRARY } from '../src/data/exercises'
import { MOVES } from '../src/data/moves'
import { flag, loadRemote, privacy, pull, remote, setPrivacy } from '../src/lib/remote'
import { consent, flush, scrub, startUsage, track } from '../src/lib/usage'
import { DEFAULT_SETTINGS } from '../src/data/templates'
import { makeSession } from '../src/lib/active'

const S = { ...DEFAULT_SETTINGS, supabaseUrl: 'https://x.supabase.co', supabaseKey: 'sb_publishable_x' }
const calls: { path: string; body: any }[] = []; let fail = false // eslint-disable-line @typescript-eslint/no-explicit-any
let answer: Record<string, unknown> = {}
beforeEach(async () => {
  await wipe(); calls.length = 0; fail = false; answer = {}; remote.set({ flags: {}, maintenance: null, content: 0, beta: false, messages: [] }); privacy.set({ online: true, stats: false, reports: false, asked: null })
  vi.stubGlobal('fetch', async (u: string, i: RequestInit) => { if (fail) throw new TypeError('Failed to fetch'); const path = new URL(u).pathname.split('/').pop()!; calls.push({ path, body: JSON.parse(String(i.body)) }); return new Response(JSON.stringify(answer[path] ?? null), { status: 200 }) })
})
const bench = LIBRARY.find(e => e.id === 'bankdruecken')!
const ex = (o: Record<string, unknown> = {}): Item => ({ kind: 'exercise', id: 'x-neu', data: { id: 'x-neu', de: 'Neu', en: 'New', primary: 'Brust', secondary: [], equipment: 'Langhantel', kind: 'weight', unilateral: false, desc: 'So geht es.', ...o } })
describe('Inhalte vom Server', () => {
  it('ergänzt neue Übungen und nimmt unbenutzte wieder zurück', async () => { await apply([ex()]); expect((await db.exercises.get('x-neu'))?.de).toBe('Neu'); await apply([ex({ de: 'Anders' })]); expect((await db.exercises.get('x-neu'))?.de).toBe('Anders'); await apply([{ ...ex(), data: null }]); expect(await db.exercises.get('x-neu')).toBeUndefined() })
  it('eine zurückgenommene, aber trainierte Übung bleibt archiviert erhalten', async () => {
    await apply([ex()]); const s = makeSession({ settings: DEFAULT_SETTINGS, exercises: new Map([['x-neu', (await db.exercises.get('x-neu'))!]]), sessions: [], location: null } as never, {}); s.exercises = [{ id: 'e', exerciseId: 'x-neu', name: 'Neu', sets: [] } as never]; await db.sessions.add(s); await apply([]); expect((await db.exercises.get('x-neu'))?.archived).toBe(true); expect((await db.sessions.get(s.id))?.exercises[0].name).toBe('Neu')
  })
  it('überschreibt weder eigene Übungen noch eigene Änderungen, Notizen und Favoriten', async () => {
    await db.exercises.add({ ...ex().data, custom: true, de: 'Meine' } as never); await db.exercises.update('bankdruecken', { desc: 'Meine Technik', fav: true, notes: 'Bank 4' }); await apply([ex(), { kind: 'exercise', id: 'bankdruecken', data: { ...bench, de: 'Flachbankdrücken', desc: 'Neu vom Server' } }])
    expect((await db.exercises.get('x-neu'))?.de).toBe('Meine'); expect(await db.exercises.get('bankdruecken')).toMatchObject({ de: 'Flachbankdrücken', desc: 'Meine Technik', fav: true, notes: 'Bank 4' }); await apply([]); expect(await db.exercises.get('bankdruecken')).toMatchObject({ de: bench.de, desc: 'Meine Technik', fav: true })
  })
  it('Vorlagen: neue kommen dazu, geänderte und gelöschte bleiben, wie die Person sie hinterlassen hat', async () => {
    const t = (o = {}): Item => ({ kind: 'template', id: 'c-neu', data: { id: 'c-neu', name: 'Neu', color: '#828B68', sport: 'strength', desc: '', muscles: [], items: [], order: 1, ...o } }); await apply([t()]); expect((await db.templates.get('c-neu'))?.name).toBe('Neu'); await apply([t({ name: 'Zwei' })]); expect((await db.templates.get('c-neu'))?.name).toBe('Zwei')
    await db.templates.update('c-neu', { name: 'Mein Plan' }); await apply([t({ name: 'Drei' })]); expect((await db.templates.get('c-neu'))?.name).toBe('Mein Plan'); await apply([]); expect(await db.templates.get('c-neu')).toBeTruthy(); await db.templates.delete('c-neu'); await apply([t()]); await db.templates.delete('c-neu'); await apply([t({ name: 'Vier' })]); expect(await db.templates.get('c-neu')).toBeUndefined(); expect((await db.templates.get('tpl-push'))?.name).toBe('Push')
  })
  it('Anleitungen der Aufwärmübungen lassen sich ändern und zurücknehmen', async () => { const old = MOVES[0].how; const n = MOVES.length; await apply([{ kind: 'move', id: MOVES[0].id, data: { id: MOVES[0].id, how: 'Neu' } }, { kind: 'move', id: 'x-m', data: { ...MOVES[0], id: 'x-m', name: 'M' } }]); expect(MOVES[0].how).toBe('Neu'); expect(MOVES).toHaveLength(n + 1); await apply([]); expect(MOVES[0].how).toBe(old); expect(MOVES).toHaveLength(n) })
})
describe('Freischaltung', () => {
  it('ohne Server ist alles an, danach gilt der letzte Stand auch offline', async () => { expect(flag('duo')).toBe(true); answer.app_start = { flags: { duo: false, scanner: 0, recaps: 100 }, maintenance: 'Pause', content: 0, beta: false, messages: [] }; await pull(S, true); expect([flag('duo'), flag('scanner'), flag('recaps'), flag('strava')]).toEqual([false, false, true, true]); remote.set({ flags: {}, maintenance: null, content: 0, beta: false, messages: [] }); fail = true; await loadRemote(); await pull(S, true); expect(flag('duo')).toBe(false); expect(remote.get().maintenance).toBe('Pause') })
  it('fragt nicht, wenn der Abruf ausgeschaltet ist', async () => { await setPrivacy({ online: false }); await pull(S, true); expect(calls).toEqual([]) })
})
describe('Statistik', () => {
  it('ohne Zustimmung entsteht nichts, weder am Gerät noch im Netz', async () => { startUsage(S); track('training_start'); await flush(); expect(await db.meta.get('usage')).toBeUndefined(); expect(calls.filter(c => c.path === 'app_events')).toEqual([]) })
  it('sammelt offline, sendet später, nur einmal, und löscht beim Widerruf', async () => {
    startUsage(S); await consent({ stats: true }); fail = true; track('training_done', { min: 40, sport: 'run' }); await flush(); fail = false; await flush(); const sent = calls.filter(c => c.path === 'app_events'); expect(sent).toHaveLength(1); expect(sent[0].body.p.events.map((e: { n: string }) => e.n)).toEqual(['app_open', 'training_done']); expect(JSON.stringify(sent[0].body)).not.toMatch(/user|mail|name/)
    await flush(); expect(calls.filter(c => c.path === 'app_events')[1].body.p.events).toEqual([]); await consent({ stats: false }); expect(calls.at(-1)).toMatchObject({ path: 'app_forget', body: { p_dev: sent[0].body.p.dev.id } })
  })
  it('entfernt persönliche Angaben aus Fehlermeldungen', () => { expect(scrub(`Fehler bei "Judiths Plan" für a.b@c.at um 12:30 auf https://x.y/z?q=1`)).toBe('Fehler bei … für … um #:# auf …') })
})
