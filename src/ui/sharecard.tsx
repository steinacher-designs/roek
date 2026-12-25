import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, Share } from 'lucide-react'
import type { Session } from '../lib/types'
import { useData } from '../lib/data'
import { patchSettings } from '../lib/db'
import { sessionStats } from '../lib/calc'
import type { PR } from '../lib/stats'
import { dateLong, hm, num, kg, toDisp, unitFor, unitLabel } from '../lib/format'
import { drawCard, loadAssets, SW, type Assets } from '../lib/scene'
import { saveFile, shareFile } from '../lib/film'
import { Btn, Chips, Label, Sheet } from './kit'
import { asset, toast } from './store'

const FIELDS: [string, string][] = [['duration', 'Dauer'], ['exercises', 'Übungen'], ['sets', 'Sätze'], ['volume', 'Bewegtes Gewicht'], ['reps', 'Wiederholungen'], ['records', 'Rekorde'], ['date', 'Datum']]
const PHOTOS: [string, string, string][] = [['forest', 'Wald', '#2c3526'], ['alpine', 'Berge', '#2a3136'], ['obsidian', 'Stein', '#25221d'], ['concrete', 'Beton', '#3a3a35']]
/** 9:16-Grafik für Stories. Was darauf steht, wählt der Nutzer. */
export function ShareCard({ s, prs, onClose }: { s: Session; prs: PR[]; onClose: () => void }) {
  const d = useData(); const f = d.settings.shareFields; const [ph, setPh] = useState('forest'); const [a, setA] = useState<Assets | null>(null); const cv = useRef<HTMLCanvasElement>(null); const st = sessionStats(s, d.settings.bwVolume)
  useEffect(() => { void loadAssets(PHOTOS.map(p => p[0]), asset).then(setA) }, [])
  const data = useMemo(() => ({ name: s.name, date: f.includes('date') ? dateLong(s.startedAt) : '', photo: ph, tint: PHOTOS.find(p => p[0] === ph)![2], stats: ([['duration', `${hm(s.duration)} h`, 'Trainingszeit'], ['exercises', num(st.exercises, 0), 'Übungen'], ['sets', num(st.work, 0), 'Arbeitssätze'], ['volume', st.workVolume >= 1000 && unitLabel() === 'kg' ? `${num(st.workVolume / 1000, 1)} t` : `${num(toDisp(st.workVolume), 0)} ${unitLabel()}`, 'bewegt'], ['reps', num(st.reps, 0), 'Wiederholungen']] as [string, string, string][]).filter(x => f.includes(x[0]) && (x[0] !== 'volume' || st.workVolume)).map(x => [x[1], x[2]] as [string, string]), records: f.includes('records') ? prs.slice(0, 3).map(p => `${p.name}, ${p.kind === 'weight' ? `${kg(p.value, unitFor(p.exerciseId))} × ${p.reps}` : `${p.value} Wdh.`}`) : [] }), [s, f, ph, prs, st.workVolume]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const c = cv.current; if (a && c) { c.width = SW; c.height = 1920; drawCard(c.getContext('2d')!, 1920, a, data) } }, [a, data])
  const out = async (save: boolean) => { const b = await new Promise<Blob | null>(ok => cv.current!.toBlob(ok, 'image/png')); if (!b) return toast('Das Bild konnte nicht erstellt werden'); const n = `RØK ${s.name}.png`; if (save) { saveFile(b, n); toast('Bild gespeichert') } else if ((await shareFile(b, n)) === 'saved') toast('Bild gespeichert') }
  return <Sheet title="Teilen" sub="Hochformat für Stories" onClose={onClose}><canvas ref={cv} className="mx-auto block rounded-[18px] bg-white/[.06]" style={{ height: 'min(46dvh, 420px)', aspectRatio: '9 / 16' }} role="img" aria-label={`Grafik zu ${s.name}`} />
    <div className="grid grid-cols-2 gap-2 mt-4"><Btn onClick={() => void out(false)} disabled={!a}><Share size={17} strokeWidth={1.8} />Teilen</Btn><Btn kind="soft" onClick={() => void out(true)} disabled={!a}><Download size={17} strokeWidth={1.8} />Speichern</Btn></div>
    <Label>Hintergrund</Label><Chips wrap label="Hintergrund" value={ph} set={setPh} options={PHOTOS.map(p => [p[0], p[1]] as [string, string])} /><Label>Was zu sehen ist</Label><Chips wrap label="Angaben" value={f} set={k => void patchSettings({ shareFields: f.includes(k) ? f.filter(x => x !== k) : [...f, k] })} options={FIELDS} /></Sheet>
}
