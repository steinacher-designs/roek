import { useMemo, useState } from 'react'
import { X } from 'lucide-react'
import { db, remove } from '../lib/db'
import { addDays, dateLong, dayKey, plural, uid } from '../lib/format'
import { habitKey, HABITS, links } from '../lib/vital'
import { Btn, Card, Chips, IconBtn, Rows, Section, Seg, Sheet, Text, ToggleRow } from '../ui/kit'
import { confirmDelete, toast } from '../ui/store'
import { Frame, setVital, useDay } from './Today'

const NOYES: [number, string][] = [[0, 'Nein'], [1, 'Ja']]
/** Freiwilliges Tagebuch. Jede Antwort wird sofort gesichert und lässt sich durch erneutes Tippen löschen. */
export function Journal() {
  const { d, x } = useDay(); const v = x.v; const [edit, setEdit] = useState(false); const [back1, setBack] = useState(false); const day = back1 ? addDays(dayKey(), -1) : dayKey(); const real = d.body
  const res = useMemo(() => (v.journal && !x.demo ? links(x.ix, real, v, x.cfg, x.k) : null), [v, x.ix, real, x.cfg, x.k, x.demo])
  const list = [...v.items.filter(i => HABITS[i]).map(i => ({ id: i, name: HABITS[i].name, opts: HABITS[i].opts })), ...v.own.map(o => ({ id: `own:${o.id}`, name: o.name, opts: NOYES }))]
  const at = (id: string) => real.find(b => b.id === `${habitKey(id)}:${day}`)?.value ?? null; const put = (id: string, n: number) => { const key = habitKey(id); const k = `${key}:${day}`; void (at(id) === n ? remove('body', k) : db.body.put({ id: k, key, date: day, value: n })) }
  if (!v.journal) return <Frame title="Tagebuch" demo={false}><Rows><ToggleRow label="Tagebuch" sub="Freiwillig, jeden Tag ein paar Tipps" on={false} set={() => void setVital(d, { journal: true })} /></Rows><p className="sub mt-4 px-1 leading-relaxed">Halte fest, was deinen Schlaf und deine Erholung beeinflussen könnte, zum Beispiel Koffein, Alkohol oder Stress. Nach einigen Wochen vergleicht RØK Tage mit und ohne. Alles bleibt privat und erscheint nie in einem Bild zum Teilen.</p></Frame>
  const seen = res?.list.filter(l => !l.flat) ?? []; const flat = res?.list.filter(l => l.flat) ?? []
  return <Frame title="Tagebuch" demo={false}><Seg label="Tag" value={back1 ? 'g' : 'h'} set={q => setBack(q === 'g')} options={[['h', 'Heute'], ['g', 'Gestern']]} /><p className="sub mt-3 px-1">{dateLong(day)}</p>
    <Card className="rows mt-3">{list.map(i => <div key={i.id} className="px-[18px] py-3.5"><div className="mb-2.5">{i.name}</div><Chips wrap label={i.name} value={at(i.id) == null ? null : String(at(i.id))} set={q => put(i.id, +q)} options={i.opts.map(([n, t]) => [String(n), t] as [string, string])} /></div>)}{!list.length && <p className="px-[18px] py-4 text-[var(--ink-2)]">Wähle aus, was du festhalten möchtest.</p>}</Card><Btn kind="soft" className="w-full mt-3" onClick={() => setEdit(true)}>Auswahl anpassen</Btn>
    <Section title="Zusammenhänge">{x.demo ? <p className="sub px-1">Mit Demodaten gibt es keine Auswertung.</p> : seen.length || flat.length ? <><Card className="rows">{[...seen, ...flat.slice(0, 4)].map(l => <div key={l.id} className="px-[18px] py-3.5"><p className="leading-snug">{l.text}</p><p className="sub mt-1">{l.yes} Tage damit, {l.no} ohne</p></div>)}</Card><p className="sub mt-2 px-1 leading-relaxed">Beobachtungen aus deinen Einträgen, kein Beweis für eine Ursache.</p></> : <p className="sub px-1 leading-relaxed">{res && res.need > 0 ? `Frühestens nach ${plural(res.need, 'weiterem Eintrag', 'weiteren Einträgen')}, damit kein Zufall als Zusammenhang erscheint.` : 'Noch gibt es zu wenig Tage mit und ohne deine Gewohnheiten, um sie zu vergleichen.'}</p>}</Section>
    {edit && <Pick onClose={() => setEdit(false)} />}</Frame>
}
function Pick({ onClose }: { onClose: () => void }) {
  const { d, x } = useDay(); const v = x.v; const [name, setName] = useState(''); const add = () => { const n = name.trim().slice(0, 40); if (!n) return; void setVital(d, { own: [...v.own, { id: uid().slice(0, 8), name: n }] }); setName('') }
  const drop = async (id: string, n: string) => { if (!(await confirmDelete(`„${n}“ entfernen?`, 'Auch die bisherigen Einträge dazu werden gelöscht.', 'Entfernen'))) return; for (const b of await db.body.where('key').equals(`j:own:${id}`).toArray()) await remove('body', b.id); await setVital(d, { own: v.own.filter(o => o.id !== id) }); toast('Entfernt') }
  return <Sheet title="Was möchtest du festhalten?" onClose={onClose}><Rows>{Object.entries(HABITS).map(([id, h]) => <ToggleRow key={id} label={h.name} on={v.items.includes(id)} set={on => void setVital(d, { items: on ? [...v.items, id] : v.items.filter(i => i !== id) })} />)}{v.own.map(o => <div key={o.id} className="row"><span className="flex-1">{o.name}</span><IconBtn label={`${o.name} entfernen`} onClick={() => void drop(o.id, o.name)}><X size={17} strokeWidth={1.6} /></IconBtn></div>)}</Rows>
    {v.own.length < 8 && <form className="mt-4" onSubmit={e => { e.preventDefault(); add() }}><Text label="Eigene Gewohnheit" placeholder="Zum Beispiel: spät gegessen" maxLength={40} value={name} set={setName} /><Btn kind="soft" className="w-full mt-2" type="submit" disabled={!name.trim()}>Hinzufügen</Btn></form>}
    <Rows className="mt-5"><ToggleRow label="Tagebuch" sub="Ausschalten, Einträge bleiben" on set={() => { void setVital(d, { journal: false }); onClose() }} /></Rows></Sheet>
}
