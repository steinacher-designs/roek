import { describe, expect, it } from 'vitest'
import { matchExercise, parseDate, parseSets, parseText } from '../src/lib/notation'
import { derive, parseFile, parseGpx, parseTcx } from '../src/lib/importers'
import { LIBRARY } from '../src/data/exercises'

const P = (s: string) => parseSets(s).sets.map(x => [x.type, x.weight, x.reps, x.pct])
describe('Schreibweisen im Trainingsbuch', () => {
  it.each([
    ['40kg x 8', [['A', 40, 8, null]]], ['3x10 50kg', [['A', 50, 10, null], ['A', 50, 10, null], ['A', 50, 10, null]]], ['40/8', [['A', 40, 8, null]]], ['42,5/6', [['A', 42.5, 6, null]]],
    ['W1 30kg 10', [['W', 30, 10, null]]], ['60% x 5', [['A', null, 5, 60]]], ['80x8,8,7', [['A', 80, 8, null], ['A', 80, 8, null], ['A', 80, 7, null]]], ['80kg 2x8', [['A', 80, 8, null], ['A', 80, 8, null]]],
    ['72,5 x 8  72,5 x 7', [['A', 72.5, 8, null], ['A', 72.5, 7, null]]], ['D1 40 x 12', [['D', 40, 12, null]]], ['40/8, 42,5/6, 45/5', [['A', 40, 8, null], ['A', 42.5, 6, null], ['A', 45, 5, null]]], ['01. 80 x 8', [['A', 80, 8, null]]],
  ])('%s', (s, e) => expect(P(s)).toEqual(e))
  it('erfindet nichts: unlesbar und fehlend bleibt leer und markiert', () => { const [a] = parseSets('80 x ?').sets; expect(a.reps).toBeNull(); expect(a.unsure).toContain('reps'); const b = parseSets('3x10').sets; expect(b).toHaveLength(3); expect(b[0].weight).toBeNull(); expect(b[0].unsure).toContain('weight'); expect(parseSets('60% x 5').sets[0].unsure).toContain('weight') })
  it('Pausenzeit', () => { expect(parseSets('80x8 Pause 2min').sets[0].rest).toBe(120); expect(parseSets('80x8 P 90s').sets[0]).toMatchObject({ rest: 90, weight: 80, reps: 8 }) })
  it('Datum', () => { expect(parseDate('12.03.2024')?.date).toBe('2024-03-12'); expect(parseDate('Mo 5.1.26')?.date).toBe('2026-01-05'); expect(parseDate('24.12.', new Date(2026, 5, 1))).toMatchObject({ date: '2025-12-24', unsure: true }); expect(parseDate('42,5/6')).toBeNull(); expect(parseDate('31.02.2026')).toBeNull() })
  it('ganze Seite', () => {
    const t = parseText(['12.03.2024 Push', 'Bankdrücken  W1 30kg 10', '70x8  70x8  70/7', 'Schrägbank 3x10 50kg', 'sauber, Griff enger', 'Seitheben: 10/15, 10/12', '15.03.2024', 'Pull', 'Klimmzug 3x8', 'Latziehen 60kg x 10'], LIBRARY)
    expect(t).toHaveLength(2); expect(t[0]).toMatchObject({ date: '2024-03-12', name: 'Push' }); expect(t[0].exercises.map(e => [e.exerciseId, e.sets.length])).toEqual([['bankdruecken', 4], ['schraegbankdruecken', 3], ['seitheben', 2]]); expect(t[0].exercises[1].note).toContain('Griff')
    expect(t[1]).toMatchObject({ date: '2024-03-15', name: 'Pull' }); expect(t[1].exercises.map(e => e.exerciseId)).toEqual(['klimmzuege', 'latzug'])
  })
  it('geringe Lesesicherheit wird markiert', () => expect(parseText([{ text: 'Bankdrücken 80x8', conf: 50 }], LIBRARY)[0].exercises[0]).toMatchObject({ unsure: ['name'], sets: [{ unsure: ['weight', 'reps'] }] }))
  it('unbekannte Überschrift vor reinen Satzzeilen wird eigene Übung, unlesbare Zeile bleibt sichtbar', () => { const t = parseText([{ text: 'Bankdrücken', conf: 60 }, { text: '70 x 8', conf: 60 }, { text: '72.5% kg/86 lb/', conf: 60 }, { text: 'Bethlehem', conf: 60 }, { text: '10 x 15', conf: 60 }], LIBRARY)[0]; expect(t.exercises.map(e => [e.exerciseId, e.sets.length])).toEqual([['bankdruecken', 2], [null, 1]]); expect(t.exercises[0].sets[1]).toMatchObject({ weight: null, reps: null }) })
  it('Tippfehler', () => { expect(matchExercise('Bankdrucken', LIBRARY)?.id).toBe('bankdruecken'); expect(matchExercise('Beinpres e', LIBRARY)?.id).toBe('beinpresse'); expect(matchExercise('xyzq', LIBRARY)).toBeNull() })
})
const T0 = Date.parse('2026-12-01T07:00:00Z')
// 5,5 km mit 3 m/s nach Norden
const PTS = Array.from({ length: 370 }, (_, i) => ({ lat: 48.2 + (i * 15) / 111195, lon: 16.37, t: T0 + i * 5000, ele: 200 + (i < 100 ? i * 0.5 : 50), hr: 140 }))
const GPX = `<?xml version="1.0"?><gpx xmlns="http://www.topografix.com/GPX/1/1" xmlns:ns3="http://www.garmin.com/xmlschemas/TrackPointExtension/v1"><trk><name>Morgenlauf</name><type>running</type><trkseg>${PTS.map(p => `<trkpt lat="${p.lat}" lon="${p.lon}"><ele>${p.ele}</ele><time>${new Date(p.t).toISOString()}</time><extensions><ns3:TrackPointExtension><ns3:hr>${p.hr}</ns3:hr></ns3:TrackPointExtension></extensions></trkpt>`).join('')}</trkseg></trk></gpx>`
describe('Aktivitätsdateien', () => {
  it('GPX', () => { const { activity: a, points } = parseGpx(GPX, 200); expect(a).toMatchObject({ name: 'Morgenlauf', sport: 'run', avgHr: 140, duration: 1845, moving: 1845 }); expect(a.distance).toBeGreaterThan(5500); expect(a.distance).toBeLessThan(5560); expect(a.elevation).toBeGreaterThan(45); expect(a.elevation).toBeLessThanOrEqual(50); expect(a.best!['5000']).toBeGreaterThan(1650); expect(a.best!['5000']).toBeLessThan(1680); expect(a.splits).toHaveLength(5); expect(a.hrZones![2]).toBeGreaterThan(1800); expect(points).toHaveLength(370) })
  it('TCX mit Runden', () => { const { activity: a } = parseTcx(`<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2"><Activities><Activity Sport="Biking"><Id>2026-12-01T07:00:00Z</Id><Lap StartTime="2026-12-01T07:00:00Z"><TotalTimeSeconds>600</TotalTimeSeconds><DistanceMeters>5000</DistanceMeters><Calories>100</Calories><Track><Trackpoint><Time>2026-12-01T07:00:00Z</Time><DistanceMeters>0</DistanceMeters></Trackpoint><Trackpoint><Time>2026-12-01T07:10:00Z</Time><DistanceMeters>5000</DistanceMeters></Trackpoint></Track></Lap></Activity></Activities></TrainingCenterDatabase>`); expect(a).toMatchObject({ sport: 'ride', distance: 5000, duration: 600, kcal: 100 }); expect(a.laps).toHaveLength(1) })
  it('Fehler werden verständlich gemeldet', async () => { const f = (n: string, s: string) => ({ name: n, arrayBuffer: async () => new TextEncoder().encode(s).buffer as ArrayBuffer }); await expect(parseFile(f('a.pdf', ''))).rejects.toThrow(/Unterstützt/); await expect(parseFile(f('a.gpx', '<gpx></gpx>'))).rejects.toThrow(/keine Punkte/); await expect(parseFile(f('a.fit', 'kaputt'))).rejects.toThrow() })
  it('leere Spur', () => expect(derive([]).distance).toBeNull())
})
