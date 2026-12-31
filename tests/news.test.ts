import 'fake-indexeddb/auto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { beforeEach, describe, expect, it } from 'vitest'
import pkg from '../package.json'
import lock from '../package-lock.json'
import { db } from '../src/lib/db'
import { BEFORE, cmp, digest, loadNews, NEWS, QUIET, setRead, setShown, target, unread } from '../src/lib/news'
import { RELEASES, type Release } from '../src/releases'
import { DEFAULT_SETTINGS } from '../src/data/templates'

describe('Release Notes', () => {
  it('oberster Eintrag gehört zur aktuellen Version', () => { expect(RELEASES[0].v).toBe(NEWS); expect(QUIET ?? NEWS).toBe(pkg.version); if (QUIET) expect(cmp(QUIET, NEWS)).toBe(1); expect(lock.version).toBe(pkg.version); expect(lock.packages[''].version).toBe(pkg.version) })
  it('absteigend, einmalig, mit gültigem Datum', () => { RELEASES.forEach((r, i) => { expect(r.v).toMatch(/^\d+\.\d+\.\d+$/); expect(r.date).toMatch(/^\d{4}-\d\d-\d\d$/); expect(Number.isNaN(Date.parse(r.date))).toBe(false); if (i) { expect(cmp(RELEASES[i - 1].v, r.v)).toBe(1); expect(RELEASES[i - 1].date >= r.date).toBe(true) } }) })
  it('jede Version nennt etwas, kurz und ohne Emojis', () => { for (const r of RELEASES) { const t = [...(r.neu ?? []).flatMap(f => [f.title, f.text]), ...(r.better ?? []), ...(r.fixed ?? [])]; expect(t.length).toBeGreaterThan(0); for (const x of t) { expect(x.trim()).toBe(x); expect(x.length).toBeGreaterThan(2); expect(x.length).toBeLessThanOrEqual(130); expect(x).not.toMatch(/\p{Extended_Pictographic}|TODO|Lorem|Platzhalter/u) } } })
  it('Vorschaubilder sind vorhanden und klein', () => { for (const s of RELEASES.flatMap(r => (r.neu ?? []).flatMap(f => f.shots ?? []))) { const p = `public/news/${s}.webp`; expect(existsSync(p), p).toBe(true); expect(statSync(p).size).toBeLessThan(41e3) } })
  it('Erweiterungen haben immer einen Weg zum Schalter', () => { for (const f of RELEASES.flatMap(r => r.neu ?? [])) if (f.to?.ext) { expect(f.to.off).toMatch(/einstellungen/); expect(f.to.flag).toBe(f.to.ext) } })
  it('Cache und Anzeige nutzen dieselbe Nummer', () => { const c = readFileSync('vite.config.ts', 'utf8'); expect(c).toContain('const version = pkg.version'); expect(c).toContain('cacheId: `roek-${version}`') })
})

const F = (title: string) => ({ icon: RELEASES.find(r => r.neu?.length)!.neu![0].icon, title, text: title })
const L: Release[] = [{ v: '3.2.0', date: '2027-03-01', neu: [F('A'), F('B')], fixed: ['f1'] }, { v: '3.10.0', date: '2027-05-01', neu: [F('A'), F('C')], better: ['b1', 'b2'] }, { v: '3.1.0', date: '2027-01-01', neu: [F('D'), F('E'), F('G')], better: ['b1', 'b3', 'b4'] }]
describe('Zusammenfassung', () => {
  it('vergleicht Zahlen, nicht Text', () => { expect(cmp('2.10.0', '2.9.21')).toBe(1); expect(cmp('2.9.21', '2.9.21')).toBe(0); expect(cmp('1.9', '2.0.0')).toBe(-1) })
  it('nichts Neues ergibt nichts', () => expect(digest(L, '3.10.0', '3.10.0')).toBeNull())
  it('nur Versionen bis zur laufenden', () => expect(digest(L, '3.1.0', '3.2.0')).toMatchObject({ to: '3.2.0', count: 1, small: ['f1'] }))
  it('fasst Verpasstes zusammen, Doppeltes einmal, Neuestes zuerst', () => { const d = digest(L, '3.0.0', '3.10.0')!; expect(d).toMatchObject({ from: '3.1.0', to: '3.10.0', count: 3, date: '2027-05-01' }); expect(d.neu.map(f => f.title)).toEqual(['A', 'C', 'B', 'D', 'E']); expect(d.small).toEqual(['b1', 'b2', 'b3', 'b4']); expect(d.more).toBe(2) })
})

describe('Merken', () => {
  beforeEach(async () => { await db.meta.clear(); await db.settings.clear(); await db.settings.put({ ...DEFAULT_SETTINGS, updatedAt: 1 }) })
  it('ohne Eintrag gilt die Version vor der ersten Vorstellung', async () => { const m = await loadNews(); expect(m).toEqual({ shown: BEFORE, read: BEFORE }); expect(unread(m, '2.10.0')).toBe(true) })
  it('gezeigt ist nicht gelesen', async () => { await setShown('2.10.0'); const m = await loadNews(); expect(m).toEqual({ shown: '2.10.0', read: BEFORE }); await setRead('2.10.0'); expect(unread(await loadNews(), '2.10.0')).toBe(false) })
  it('ein älterer Stand überschreibt nie einen neueren', async () => { await setRead('2.12.0'); await setShown('2.10.0'); await db.settings.update('main', { news: { shown: '2.9.0', read: '2.9.0' } }); expect(await loadNews()).toEqual({ shown: '2.12.0', read: '2.12.0' }) })
  it('der Stand eines anderen Geräts zählt', async () => { await db.settings.update('main', { news: { shown: '2.11.0', read: '2.10.0' } }); expect(await loadNews()).toEqual({ shown: '2.11.0', read: '2.10.0' }) })
  it('unbrauchbare Einträge stören nicht', async () => { await db.meta.put({ id: 'news', value: { shown: 'x', read: 7 } }); expect((await loadNews()).shown).toBe(BEFORE) })
  it('ohne frischen Abgleich gelten die Einstellungen nicht als geändert', async () => { await db.settings.update('main', { name: 'A' }); const a = (await db.settings.get('main'))!.updatedAt; await new Promise(r => setTimeout(r, 5)); await setRead('2.10.0'); const s = (await db.settings.get('main'))!; expect(s.updatedAt).toBe(a); expect(s.name).toBe('A'); expect(s.news?.read).toBe('2.10.0') })
  it('nach einem Abgleich wandert der Stand mit', async () => { await db.settings.update('main', { name: 'A' }); const a = (await db.settings.get('main'))!.updatedAt!; await new Promise(r => setTimeout(r, 5)); await db.meta.put({ id: 'lastSync', value: Date.now() }); await setRead('2.10.0'); expect((await db.settings.get('main'))!.updatedAt!).toBeGreaterThan(a) })
})

it('Ausprobieren schaltet nichts ein und achtet gesperrte Funktionen', () => {
  const f = RELEASES.flatMap(r => r.neu ?? []).find(x => x.to?.ext === 'combat')!; const s = structuredClone(DEFAULT_SETTINGS); const yes = () => true
  expect(target(f, s, yes)).toBe('/combat/einstellungen'); expect(s.ext.combat).toBeFalsy(); expect(target(f, { ...s, ext: { ...s.ext, combat: true } }, yes)).toBe('/combat'); expect(target(f, s, () => false)).toBeNull(); expect(target({ ...f, to: undefined }, s, yes)).toBeNull()
})
