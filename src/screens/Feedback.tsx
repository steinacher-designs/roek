import { useEffect, useState } from 'react'
import { ImagePlus, Star, X } from 'lucide-react'
import { useData } from '../lib/data'
import { useActive } from '../lib/active'
import { db } from '../lib/db'
import { explain } from '../lib/cloud'
import { ago } from '../lib/format'
import { ask, feedbackKey, markSeen, remote, seen, type Msg } from '../lib/remote'
import { techInfo, track } from '../lib/usage'
import { apply, up } from '../lib/update'
import { Btn, Chips, Empty, Header, IconBtn, Label, Page, Row, Rows, Sheet, Text, ToggleRow } from '../ui/kit'
import { back, toast, useStore } from '../ui/store'

type Kind = 'bug' | 'better' | 'wish' | 'general' | 'rating'
const KINDS: [Kind, string][] = [['bug', 'Fehler melden'], ['better', 'Verbesserung'], ['wish', 'Funktionswunsch'], ['general', 'Allgemein'], ['rating', 'Bewertung']]
const HINT: Record<Kind, string> = { bug: 'Was ist passiert, und was hast du davor gemacht?', better: 'Was könnte besser sein?', wish: 'Was fehlt dir, und wofür würdest du es verwenden?', general: 'Was möchtest du sagen?', rating: 'Möchtest du etwas dazu sagen?' }
/** Bild verkleinern und neu schreiben. Dabei fallen auch Ortsangaben aus der Datei weg. */
async function shrink(f: File): Promise<string> { const b = await createImageBitmap(f); for (const [m, q] of [[1600, 0.82], [1200, 0.7]] as const) { const k = Math.min(1, m / Math.max(b.width, b.height)); const c = document.createElement('canvas'); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext('2d')!.drawImage(b, 0, 0, c.width, c.height); const u = c.toDataURL('image/jpeg', q); if (u.length < 2.6e6) return u } throw new Error('Das Bild ist zu groß.') }

export default function Feedback() {
  const d = useData(); const live = !!useActive(); const [kind, setKind] = useState<Kind>('bug'); const [title, setTitle] = useState(''); const [body, setBody] = useState(''); const [rating, setRating] = useState(0); const [contact, setContact] = useState(''); const [shot, setShot] = useState<string | null>(null); const [tech, setTech] = useState(false); const [web, setWeb] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [id] = useState(() => crypto.randomUUID())
  const info = techInfo(); const ok = kind === 'rating' ? rating > 0 : body.trim().length >= 3
  const send = async () => {
    if (busy || !ok) return; setBusy(true); setErr('')
    try { const r = await ask<{ shot?: boolean }>(d.settings, '/functions/v1/feedback', { id, key: await feedbackKey(true), kind, title, body, rating: kind === 'rating' ? rating : null, contact, shot: shot?.split(',')[1] ?? null, tech: tech ? info : null, web }); track('feedback_sent'); toast(r.shot === false ? 'Angekommen, aber ohne Bild' : 'Danke, dein Feedback ist angekommen'); back('/profil') }
    catch (e) { setErr(navigator.onLine ? explain(e) : 'Kein Internet. Dein Text bleibt hier stehen, bis du diese Seite verlässt.') } finally { setBusy(false) }
  }
  return <Page docked={live}><Header title="Feedback" onBack={() => back('/profil')} />
    <Chips wrap label="Art des Feedbacks" value={kind} set={setKind} options={KINDS} />
    {kind === 'rating' && <div className="flex justify-between glass px-5 py-4 mt-4" role="radiogroup" aria-label="Bewertung">{[1, 2, 3, 4, 5].map(n => <button key={n} role="radio" aria-checked={rating === n} aria-label={`${n} von 5`} className="press w-12 h-12 grid place-items-center" onClick={() => setRating(n)}><Star size={27} strokeWidth={1.4} fill={n <= rating ? 'var(--accent)' : 'none'} style={{ color: n <= rating ? 'var(--accent)' : 'var(--ink-3)' }} /></button>)}</div>}
    <Label>Titel (freiwillig)</Label><Text label="Titel" maxLength={120} placeholder="Kurz zusammengefasst" value={title} set={setTitle} />
    <Label>Beschreibung</Label><Text area label="Beschreibung" placeholder={HINT[kind]} value={body} set={setBody} />
    <Label>Bild (freiwillig)</Label>{shot ? <div className="relative w-fit"><img src={shot} alt="Angehängtes Bild" className="max-h-[220px] rounded-[18px]" /><IconBtn label="Bild entfernen" className="!absolute top-1 right-1 bg-black/55" onClick={() => setShot(null)}><X size={18} /></IconBtn></div> : <label className="btn btn-soft btn-sm !min-h-[46px] press cursor-pointer w-fit"><ImagePlus size={17} strokeWidth={1.7} />Bild auswählen<input type="file" accept="image/*" className="sr-only" data-testid="fb-file" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void shrink(f).then(setShot, () => toast('Dieses Bild lässt sich nicht öffnen')) }} /></label>}
    <Label>Kontakt für Rückfragen (freiwillig)</Label><Text label="Kontakt" autoComplete="email" autoCapitalize="off" maxLength={160} placeholder="E-Mail oder Name" value={contact} set={setContact} />
    <input tabIndex={-1} autoComplete="off" aria-hidden="true" value={web} onChange={e => setWeb(e.target.value)} style={{ position: 'absolute', left: -9999, width: 1, height: 1, opacity: 0 }} name="website" />
    <Rows className="mt-5"><ToggleRow label="Technische Angaben mitsenden" sub={`RØK ${info.v}, ${info.os}, ${info.browser}, als ${info.pwa}`} on={tech} set={setTech} /></Rows>
    <p className="sub mt-3 px-1">Antworten erscheinen hier in der App unter Nachrichten. Bist du angemeldet, wird dein Konto mitgesendet. Trainings und Körperwerte sind nie dabei.</p>
    {err && <p className="mt-4 px-1 text-[var(--rust-ink)]" role="alert">{err}</p>}<Btn className="w-full mt-5" disabled={!ok || busy} onClick={send}>{busy ? 'Wird gesendet' : 'Absenden'}</Btn></Page>
}

/* ---------- Nachrichten ---------- */
export function Inbox() {
  const r = useStore(remote); const s = useStore(seen); const live = !!useActive(); const [open, setOpen] = useState<Msg | null>(null)
  return <Page docked={live}><Header title="Nachrichten" onBack={() => back('/profil')} />{r.messages.length ? <Rows>{r.messages.map(m => <Row key={m.id} icon={<span className={`w-[7px] h-[7px] rounded-full ${s.includes(m.id) ? '' : 'bg-[var(--accent)]'}`} />} label={m.title} sub={ago(Date.parse(m.at))} onClick={() => setOpen(m)} />)}</Rows> : <Empty title="Keine Nachrichten">Neuigkeiten und Antworten auf dein Feedback erscheinen hier.</Empty>}{open && <Message m={open} onClose={() => setOpen(null)} />}</Page>
}
export function Message({ m, onClose }: { m: Msg; onClose: () => void }) {
  const d = useData(); const u = useStore(up); const [pick, setPick] = useState<number[]>([]); const [text, setText] = useState(''); const [done, setDone] = useState(false); const [err, setErr] = useState(''); const asks = m.kind === 'poll' || m.kind === 'survey'
  useEffect(() => { void markSeen(m.id); void db.meta.get(`vote:${m.id}`).then(x => { if (x) { const v = x.value as { choice: number[]; body: string }; setPick(v.choice); setText(v.body); setDone(true) } }) }, [m.id])
  // Die Stimme bekommt eine eigene Zufallskennung und lässt sich keinem Gerät und keinem Konto zuordnen
  const vote = async () => { try { const old = (await db.meta.get(`vote:${m.id}`))?.value as { voter: string } | undefined; const v = { voter: old?.voter ?? crypto.randomUUID(), choice: pick, body: text }; await ask(d.settings, '/rest/v1/rpc/app_vote', { p: { id: m.id, v: __APP_VERSION__, key: await feedbackKey(), ...v } }); await db.meta.put({ id: `vote:${m.id}`, value: v }); setDone(true); toast('Danke für deine Antwort'); onClose() } catch (e) { setErr(explain(e)) } }
  return <Sheet title={m.title} onClose={onClose} footer={asks ? <Btn className="w-full" disabled={m.kind === 'poll' ? !pick.length : text.trim().length < 2} onClick={() => void vote()}>{done ? 'Antwort ändern' : 'Antworten'}</Btn> : m.kind === 'update' && u.state === 'ready' ? <Btn className="w-full" onClick={() => void apply()}>Jetzt aktualisieren</Btn> : undefined}>
    {m.body && <p className="text-[var(--ink-2)] leading-relaxed whitespace-pre-line">{m.body}</p>}
    {m.kind === 'poll' && <div className="grid gap-2 mt-4" role="group" aria-label="Antworten">{m.opts.map((o, i) => <button key={i} className="press glass-thin rounded-[16px] px-4 min-h-[48px] py-2.5 text-left" aria-pressed={pick.includes(i)} style={pick.includes(i) ? { background: 'rgba(152,161,138,.32)', borderColor: 'rgba(233,232,225,.3)' } : undefined} onClick={() => setPick(m.multi ? (pick.includes(i) ? pick.filter(x => x !== i) : [...pick, i]) : [i])}>{o}</button>)}</div>}
    {m.kind === 'survey' && <div className="mt-4"><Text area label="Deine Antwort" placeholder="Deine Antwort" value={text} set={setText} /></div>}{asks && <p className="sub mt-3">Die Antwort ist anonym.</p>}{err && <p className="mt-3 text-[var(--rust-ink)]" role="alert">{err}</p>}</Sheet>
}
/** Neueste ungelesene Nachricht und Wartungshinweis auf der Startseite */
export function HomeNotices() {
  const r = useStore(remote); const s = useStore(seen); const [open, setOpen] = useState<Msg | null>(null); const m = r.messages.find(x => x.banner && !s.includes(x.id))
  return <>{r.maintenance != null && <div className="glass px-5 py-4 mt-4" role="status"><p className="font-medium">Wartung</p><p className="sub mt-0.5">{r.maintenance || 'Abgleich und gemeinsame Funktionen pausieren kurz.'} Dein Training speicherst du ganz normal.</p></div>}
    {m && <div className="glass flex items-center mt-4 pr-1.5"><button className="press flex-1 min-w-0 text-left pl-5 py-3.5" onClick={() => setOpen(m)}><span className="block font-medium truncate">{m.title}</span>{m.body && <span className="sub block truncate">{m.body}</span>}</button><IconBtn label="Ausblenden" onClick={() => void markSeen(m.id)}><X size={18} strokeWidth={1.6} className="opacity-60" /></IconBtn></div>}{open && <Message m={open} onClose={() => setOpen(null)} />}</>
}
