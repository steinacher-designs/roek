import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, patchSettings } from '../src/lib/db'
import { DEFAULT_SETTINGS } from '../src/data/templates'
import { DEFAULT_ADAPT } from '../src/lib/adapt'
import { adaptOn, hasHealth, forgetHealth } from '../src/lib/adaptday'
import { CATS, allows, current, decide, loadConsent, log, missing, POLICY, VERSION, type Cat, type Picks } from '../src/lib/consent'
import { privacy, setPrivacy } from '../src/lib/remote'
import { track, report } from '../src/lib/usage'
import { syncHealth } from '../src/lib/cloud'
import { makeBackup } from '../src/lib/backup'

const all = (v: boolean) => Object.fromEntries(CATS.map(c => [c, v])) as Picks
const queue = async () => (await db.meta.get('usage'))?.value as { q: unknown[]; e: unknown[] } | undefined
const tick = () => new Promise(r => setTimeout(r, 30))
afterEach(tick)
beforeEach(async () => { await Promise.all(db.tables.map(t => t.clear())); log.set([]); privacy.set({ online: true, stats: false, reports: false, asked: null }); await db.settings.put({ ...DEFAULT_SETTINGS, onboarded: true }) })

describe('Einwilligungen', () => {
  it('neue Nutzer: alles offen, alles aus, nichts wird erfasst', async () => {
    await loadConsent(); expect(missing()).toEqual(CATS); expect(CATS.some(c => allows(c))).toBe(false); track('app_open'); report('app', new Error('x')); await tick(); expect(await db.meta.get('usage')).toBeUndefined(); expect(await db.meta.get('consent')).toBeUndefined()
  })
  it('eine Entscheidung hält Kennung, Fassung, Zeit und Kategorien fest und überlebt den Neustart', async () => {
    await decide(all(true), 'all'); const e = log.get()[0]; expect(e.id).toMatch(/^[0-9a-f-]{36}$/); expect(e).toMatchObject({ policy: POLICY, how: 'all' }); expect(Object.keys(e.cats)).toEqual(CATS); log.set([]); await loadConsent(); expect(log.get()).toEqual([e]); expect(missing()).toEqual([])
  })
  it('Ablehnen zählt als Entscheidung und erzeugt keine Erfassung', async () => { await decide(all(false), 'min'); expect(missing()).toEqual([]); track('app_open'); await tick(); expect(await db.meta.get('usage')).toBeUndefined() })
  it('Widerruf wird ergänzt statt überschrieben, Gleiches erzeugt keinen Eintrag', async () => { await decide(all(true)); await decide({ stats: true }); expect(log.get()).toHaveLength(1); await decide({ stats: false }); expect(log.get()).toHaveLength(2); expect(allows('stats')).toBe(false); expect(allows('food')).toBe(true); expect(current().stats!.at).toBeGreaterThan(current().food!.at) })
  it('vor der Zustimmung Geschehenes wird nicht nachgereicht', async () => { track('training_done'); await decide({ stats: true }); await tick(); const q = (await queue())!.q as { n: string }[]; expect(q.map(x => x.n)).toEqual(['app_open']); await decide({ stats: false, reports: false }); await tick(); expect((await queue())?.q ?? []).toEqual([]) })
  it('bestehende Nutzer: frühere Antworten gelten, gefragt wird nur nach dem Rest', async () => {
    await setPrivacy({ stats: true, reports: true, asked: 5000 }); await patchSettings({ adapt: { ...DEFAULT_ADAPT, at: 9000 }, ext: { ...DEFAULT_SETTINGS.ext, adapt: true } }); await loadConsent(); expect(missing()).toEqual(['food', 'extra']); expect(privacy.get().stats).toBe(true); expect(current().health!.at).toBe(9000); expect(adaptOn((await db.settings.get('main'))!)).toBe(true)
  })
  it('bestehende Nutzer: ein früheres Nein bleibt ein Nein', async () => { await setPrivacy({ stats: false, reports: false, asked: 5000 }); await loadConsent(); expect(missing()).toEqual(['training', 'health', 'food', 'extra']); expect(allows('stats')).toBe(false) })
  it('neuer Zweck: nur diese Kategorie ruht und wird erneut gefragt', async () => {
    await decide(all(true)); const v = VERSION as Record<Cat, number>; v.stats = 2; try { await loadConsent(); expect(missing()).toEqual(['stats']); expect(privacy.get()).toMatchObject({ stats: false, reports: true }); expect(allows('health')).toBe(true); await decide({ stats: true }); expect(privacy.get().stats).toBe(true) } finally { v.stats = 1 }
  })
  it('ein Ja schaltet keine Erweiterung ein, ein Nein beendet ADAPT, ein neues Ja weckt es nicht', async () => {
    await decide(all(true)); let s = (await db.settings.get('main'))!; expect(s.ext).toEqual(DEFAULT_SETTINGS.ext); await patchSettings({ adapt: { ...DEFAULT_ADAPT, at: 1 }, ext: { ...s.ext, adapt: true } }); await decide({ health: false }); s = (await db.settings.get('main'))!; expect(s.ext.adapt).toBe(false); await decide({ health: true }); expect(adaptOn((await db.settings.get('main'))!)).toBe(false)
  })
  it('ohne Einwilligung holt RØK keine Gesundheitswerte, vorhandene lassen sich löschen', async () => {
    const f = vi.spyOn(globalThis, 'fetch'); expect(await syncHealth((await db.settings.get('main'))!)).toBe(0); expect(f).not.toHaveBeenCalled(); f.mockRestore()
    await db.body.bulkPut([{ id: 'sleep:2026-12-20', key: 'sleep', date: '2026-12-20', value: 7 }, { id: 'steps:2026-12-20', key: 'steps', date: '2026-12-20', value: 7 }, { id: 'weight:2026-12-20', key: 'weight', date: '2026-12-20', value: 80 }]); expect(await hasHealth()).toBe(true); await forgetHealth(); expect(await hasHealth()).toBe(false); expect(await db.body.count()).toBe(1)
  })
  it('der Export enthält die Entscheidungen', async () => { await decide(all(false)); expect((await makeBackup()).consents).toHaveLength(1) })
})
