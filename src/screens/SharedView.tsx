import { useMemo, useState } from 'react'
import { useData } from '../lib/data'
import { db } from '../lib/db'
import { decode, type Shared } from '../lib/share'
import { itemsFrom } from '../lib/social'
import { plural, uid } from '../lib/format'
import type { Template } from '../lib/types'
import { Btn, Card, Empty, Header, Page } from '../ui/kit'
import { photo } from '../ui/parts'
import { SportIcon } from '../ui/brand'
import { go, toast } from '../ui/store'

/** Geteilte Vorlage ansehen und übernehmen. Der Inhalt kommt vollständig aus dem Link. */
export default function SharedView({ data }: { data: string }) {
  const d = useData(); const [busy, setBusy] = useState(false); const r = useMemo<{ t?: Shared; e?: string }>(() => { try { return { t: decode(data) } } catch (e) { return { e: (e as Error).message } } }, [data]); const t = r.t; const pwa = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
  if (!t) return <Page><Header title="Vorlage" onBack={() => go('/training')} /><Empty title="Das hat nicht geklappt">{r.e}</Empty></Page>
  const take = async () => { setBusy(true); try { const items = await itemsFrom(t.plan, d.exList); const n: Template = { id: uid(), name: t.name, desc: t.desc, color: t.color, sport: t.sport, muscles: t.muscles, items, order: Math.max(0, ...d.templates.map(x => x.order)) + 1 }; await db.templates.add(n); toast('Vorlage übernommen'); go(`/vorlage/${n.id}`, true) } catch { toast('Übernehmen nicht möglich'); setBusy(false) } }
  return <Page><Header title="Geteilte Vorlage" onBack={() => go('/training')} /><Card><div className="photo h-[128px] rounded-[25px] rounded-b-[16px] p-5" style={photo(t.sport, t.name, t.color)}><SportIcon sport={t.sport} size={26} /></div><div className="px-5 pb-5 -mt-7 relative z-10"><h1 className="text-[42px] leading-none font-medium tracking-[-.048em] break-words">{t.name}.</h1>{t.desc && <p className="mt-3 text-[17px]">{t.desc}</p>}<p className="sub mt-1.5">{plural(t.plan.length, 'Übung', 'Übungen')}</p></div></Card>
    <Card className="rows mt-3">{t.plan.map((p, i) => { const w = p.sets.filter(x => x.type !== 'W'); const s = w[0]; return <div key={i} className="px-[18px] py-3.5"><p>{p.name}</p><p className="sub mt-0.5">{plural(w.length, 'Satz', 'Sätze')}{s?.repMax ? ` mit ${s.repMin && s.repMin !== s.repMax ? `${s.repMin}–` : ''}${s.repMax} Wdh.` : ''}</p></div> })}</Card>
    <Btn className="w-full mt-5" disabled={busy} onClick={take}>In meine Vorlagen übernehmen</Btn><p className="sub mt-3 px-1 leading-relaxed">Gewichte sind nicht dabei, die schlägt RØK aus deinen eigenen Trainings vor.{!pwa ? ' Hast du RØK als App auf dem Home-Bildschirm? Dann kopiere den Link und füge ihn dort unter „Training“ ein, sonst landet die Vorlage nur in diesem Browser.' : ''}</p></Page>
}
