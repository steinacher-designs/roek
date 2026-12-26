import { lazy, Suspense, useEffect, useState } from 'react'
import { useData } from '../lib/data'
import { privacy, pull, setPrivacy } from '../lib/remote'
import { CATS, current, decide, log, may, NAME, POLICY, type Cat, type Entry, type Picks } from '../lib/consent'
import { HEALTH_YES } from '../data/consents'
import { explain, getAuth } from '../lib/cloud'
import { eraseAccount, eraseDevice, exportAll } from '../lib/own'
import { hasHealth } from '../lib/adaptday'
import { Btn, Card, Row, Rows, Section, Sheet, ToggleRow } from '../ui/kit'
import { Choice, clearHealth, Facts } from '../ui/consent'
import { ask, go, toast, useStore } from '../ui/store'

const Policy = lazy(() => import('./Policy'))
const when = (t: number) => new Date(t).toLocaleString('de-AT', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const HOW: Record<Entry['how'], string> = { all: 'Alle erlaubt', min: 'Nur notwendige Daten', own: 'Einzeln gewählt', old: 'Aus einer früheren Version übernommen' }
export function PolicyPage() { return <Suspense fallback={null}><Policy /></Suspense> }
export function PrivacyPage() {
  const l = useStore(log); const p = useStore(privacy); const s = useData().settings; const cur = current(l); const [mail, setMail] = useState<string | null>(null); const [vals, setVals] = useState(false); const [sheet, setSheet] = useState<'health' | 'log' | null>(null); const [busy, setBusy] = useState(false); const last = l[l.length - 1]
  useEffect(() => { void getAuth(s).then(a => setMail(a?.user.email ?? null)).catch(() => {}); void hasHealth().then(setVals) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const off = async (x: Picks) => { await decide(x); toast(Object.keys(x).length > 1 ? 'Alles widerrufen' : 'Widerrufen'); if (x.health === false) { if (await clearHealth()) toast('Gelöscht'); setVals(await hasHealth()) } }
  const set = (c: Cat, on: boolean) => { if (!on) void off({ [c]: false }); else if (c === 'health') setSheet('health'); else void decide({ [c]: true }).then(() => toast('Gespeichert')) }
  const account = async () => { if (busy) return; try { if (await eraseAccount(s, () => setBusy(true))) { setMail(null); toast('Das Konto ist gelöscht') } } catch (e) { toast(explain(e)) } setBusy(false) }
  return <><p className="text-[var(--ink-2)] leading-relaxed px-1 mb-4">Dein Trainingstagebuch braucht nichts davon. Änderungen gelten sofort{mail ? ' und auf allen deinen Geräten' : ''}.</p>
    <Rows>{CATS.map(c => <Choice key={c} c={c} on={may(c)} set={v => set(c, v)} />)}</Rows>
    <p className="sub mt-2.5 px-1 leading-relaxed">{last ? `Zuletzt geändert am ${when(last.at)}.` : 'Noch keine Entscheidung.'} {mail ? 'Die Entscheidungen sind auch bei deinem Konto gespeichert.' : 'Ohne Konto bleiben die Entscheidungen auf diesem Gerät.'}</p>
    <Rows className="mt-4">{CATS.some(c => cur[c]?.on) && <Row label="Alle Einwilligungen widerrufen" chevron={false} onClick={async () => { if ((await ask({ title: 'Alle Einwilligungen widerrufen?', text: 'Statistik, Fehlerberichte und persönliche Vorschläge enden sofort. ADAPT wird ausgeschaltet. Deine Trainings bleiben.', actions: [{ label: 'Alle widerrufen', value: 'y', kind: 'rust' }, { label: 'Abbrechen', value: 'n', kind: 'soft' }] })) === 'y') await off(Object.fromEntries(CATS.map(c => [c, false])) as Picks) }} />}{!!l.length && <Row label="Verlauf der Entscheidungen" value={l.length} chevron onClick={() => setSheet('log')} />}<Row label="Datenschutzerklärung" sub={`Entwurf, Fassung ${POLICY}`} onClick={() => go('/einstellungen/erklaerung')} /></Rows>
    <Section title="Deine Daten"><Rows><Row label="Eigene Daten exportieren" sub="Eine Datei mit allem, auch deinen Einwilligungen" chevron={false} onClick={() => void exportAll()} />{vals && <Row label="Gesundheitswerte löschen" chevron={false} onClick={async () => { if (await clearHealth(true)) { setVals(false); toast('Gelöscht') } }} />}<Row label="Eigene Daten löschen" sub="Alles auf diesem Gerät" chevron={false} onClick={() => void eraseDevice()} />{mail && <Row danger label={busy ? 'Konto wird gelöscht' : 'Konto löschen'} sub={mail} onClick={() => void account()} />}</Rows></Section>
    <Section title="Verknüpfte Dienste"><Rows><Row label="Dienste verwalten" sub="Konto, Strava, Garmin, Apple Health" onClick={() => go('/verbindungen')} /><ToggleRow label="Neuigkeiten abrufen" sub="Nachrichten, neue Übungen und Funktionen vom RØK Server. Übertragen wird die App-Version." on={p.online} set={online => void setPrivacy({ online }).then(() => { if (online) void pull(s, true) })} /></Rows></Section>
    {sheet === 'health' && <Sheet title="Gesundheitsdaten" onClose={() => setSheet(null)}><p className="text-[17px] leading-relaxed mb-5">{HEALTH_YES}</p><Facts c="health" /><div className="grid gap-2 mt-6"><Btn kind="soft" onClick={() => { setSheet(null); void decide({ health: true }).then(() => toast('Gespeichert')) }}>Ja, ausdrücklich einwilligen</Btn><Btn kind="soft" onClick={() => setSheet(null)}>Nein</Btn></div></Sheet>}
    {sheet === 'log' && <Sheet title="Verlauf" sub="Jede Entscheidung bleibt nachvollziehbar" onClose={() => setSheet(null)}><div className="grid gap-3">{[...l].reverse().map(e => <Card key={e.id} className="px-[18px] py-4"><p>{when(e.at)}</p><p className="sub mt-0.5">{HOW[e.how]}{e.policy !== '0' && `, Fassung ${e.policy}`}</p><ul className="mt-3 grid gap-1.5 text-[15px]">{CATS.filter(c => e.cats[c]).map(c => <li key={c} className="flex gap-3"><span className="flex-1">{NAME[c]}</span><span className="text-[var(--ink-2)]">{e.cats[c]!.on ? 'Ja' : 'Nein'}</span></li>)}</ul><p className="sub mono !text-[11.5px] mt-3 break-all">{e.id}</p></Card>)}</div></Sheet>}</>
}
