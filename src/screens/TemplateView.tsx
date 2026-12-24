import { useMemo, useState } from 'react'
import { Archive, Copy, Ellipsis, FileDown, Pencil, Trash2 } from 'lucide-react'
import { useData } from '../lib/data'
import { makeExercise, refFor } from '../lib/active'
import { setLabels, typeIndex } from '../lib/calc'
import { ghosts, ghostSet } from '../lib/stats'
import { ago, plural, uid, clock } from '../lib/format'
import { db, remove } from '../lib/db'
import { Btn, Card, Empty, Header, Page, Row, Sheet } from '../ui/kit'
import { confirmDelete, go, route, toast, back } from '../ui/store'
import { describe, lastUse, photo, startSession } from '../ui/parts'
import { SportIcon } from '../ui/brand'
import { fmtSet } from '../ui/tools'
import { phases } from './LiveEndurance'

export default function TemplateView({ id }: { id: string }) {
  const d = useData(); const t = d.templates.find(x => x.id === id); const [m, setM] = useState(false); const plan = new URLSearchParams(route.get().split('?')[1]).get('plan')
  const ex = useMemo(() => t?.items.flatMap(i => { const e = d.exercises.get(i.exerciseId); return e ? [{ i, e, s: makeExercise(e, d, i), g: ghosts(d.sessions, e.id)[0], ref: refFor(e, d.sessions).value }] : [] }) ?? [], [t, d])
  if (!t) return <Page><Header title="Vorlage" /><Empty title="Diese Vorlage gibt es nicht mehr">Vergangene Trainings bleiben davon unberührt.</Empty></Page>
  const l = lastUse(t, d); const iv = t.endurance?.intervals
  const dup = async () => { const n = { ...structuredClone(t), id: uid(), name: `${t.name} Kopie`, order: Math.max(0, ...d.templates.map(x => x.order)) + 1, archived: false }; await db.templates.add(n); setM(false); go(`/vorlage/${n.id}/bearbeiten`) }
  return <Page>
    <Header title="" right={<div className="flex gap-2"><button className="pill press" aria-label="Vorlage bearbeiten" onClick={() => go(`/vorlage/${t.id}/bearbeiten`)}><Pencil size={17} strokeWidth={1.6} /></button><button className="pill press" aria-label="Weitere Aktionen" onClick={() => setM(true)}><Ellipsis size={19} strokeWidth={1.6} /></button></div>} />
    <Card><div className="photo h-[128px] rounded-[25px] rounded-b-[16px] p-5" style={photo(t.sport, t.name, t.color)}><SportIcon sport={t.sport} size={26} /></div><div className="px-5 pb-5 -mt-7 relative z-10"><h1 className="text-[46px] leading-none font-medium tracking-[-.048em] break-words">{t.name}.</h1><p className="mt-3 text-[17px]">{t.desc || t.muscles.join(', ')}</p><p className="sub mt-1">{describe(t, d)}{l ? `, zuletzt ${ago(l)}` : ''}</p>{t.notes && <p className="mt-3 text-[14px] text-[var(--sand-ink)] whitespace-pre-line">{t.notes}</p>}</div></Card>
    {t.sport === 'strength' ? <Card className="rows mt-3">{ex.map(({ i, e, s, g, ref }, n) => { const lb = setLabels(s.sets); return <button key={i.id} className="w-full text-left px-[18px] py-4" onClick={() => go(`/uebung/${e.id}`)}><span className="flex items-baseline justify-between gap-3"><span className="h3">{e.de}</span>{i.superset && i.superset === t.items[n + 1]?.superset ? <span className="sub text-[var(--steel-ink)]">Supersatz</span> : <span className="sub shrink-0">{g ? ago(g.session.startedAt) : 'neu'}</span>}</span><span className="grid grid-cols-[36px_1fr_1fr] gap-y-[3px] mt-2 mono text-[14px]">{s.sets.map((x, k) => { const p = ghostSet(g, x.type, typeIndex(s.sets, k)); return <span key={x.id} className="contents"><span className={`t-${x.type}`}>{lb[k]}</span><span className="text-[var(--ink-2)]">{x.weight != null ? fmtSet({ ...x, reps: x.reps ?? x.repMax }, e.kind) : x.type === 'W' && x.pct && !ref ? `${x.pct} %` : x.repMax ? `${x.repMin && x.repMin !== x.repMax ? `${x.repMin}–` : ''}${x.repMax} Wdh.` : 'frei'}</span><span className="text-right dim">{p ? `zuletzt ${fmtSet(p, e.kind)}` : ''}</span></span> })}</span>{i.note && <span className="block text-[13px] mt-2 text-[var(--sand-ink)]">{i.note}</span>}</button> })}{!ex.length && <p className="sub px-5 py-6">Diese Vorlage enthält noch keine Übungen.</p>}</Card>
      : iv ? <Card className="rows mt-3">{phases(iv).map((p, k) => <div className="row !min-h-[46px]" key={k}><span className="flex-1" style={{ color: p.hard ? 'var(--rust-ink)' : undefined }}>{p.name}</span><span className="mono">{clock(p.to - p.from)}</span></div>)}</Card> : null}
    <div className="sticky z-20 mt-5 grid" style={{ bottom: 'calc(var(--dock) + 12px)' }}><Btn onClick={() => startSession(d, { template: t, planId: plan })}>Training starten</Btn></div>
    {m && <Sheet title={`${t.name}.`} sub={plural(d.sessions.filter(s => s.templateId === t.id).length + d.activities.filter(a => a.templateId === t.id).length, 'Mal trainiert', 'Mal trainiert')} onClose={() => setM(false)}><div className="rows -mx-[18px]">
      <Row icon={<Pencil size={18} strokeWidth={1.6} />} label="Bearbeiten" chevron={false} onClick={() => go(`/vorlage/${t.id}/bearbeiten`)} /><Row icon={<Copy size={18} strokeWidth={1.6} />} label="Duplizieren" chevron={false} onClick={dup} />
      <Row icon={<FileDown size={18} strokeWidth={1.6} />} label="Als PDF exportieren" chevron={false} onClick={async () => { setM(false); (await import('../lib/pdf')).templatePdf(t, d.exercises) }} />
      <Row icon={<Archive size={18} strokeWidth={1.6} />} label={t.archived ? 'Aus dem Archiv holen' : 'Archivieren'} chevron={false} onClick={async () => { await db.templates.update(t.id, { archived: !t.archived }); toast(t.archived ? 'Vorlage ist wieder aktiv' : 'Vorlage archiviert', () => db.templates.update(t.id, { archived: !!t.archived })); go('/training', true) }} />
      <Row danger icon={<Trash2 size={18} strokeWidth={1.6} />} label="Löschen" onClick={async () => { setM(false); if (!(await confirmDelete(`${t.name} löschen?`, 'Bereits absolvierte Trainings bleiben unverändert im Trainingsbuch.'))) return; const undo = await remove('templates', t.id); back('/training'); toast('Vorlage gelöscht', undo) }} /></div></Sheet>}
  </Page>
}
