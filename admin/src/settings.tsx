import { useEffect, useState } from 'react'
import { call, leave, me, sb } from './api'
import { Confirm, date, Dialog, go, Head, Input, may, Pair, Part, State, Table, useApi, useDo } from './ui'
import { enroll, Pair2, verify, type Factor } from './login'
import { Picker, ROLE, type U } from './users'
export function SettingsPage() {
  const u = me.get()!; return <><Head title="Einstellungen" /><div className="grid gap-12 max-w-[760px]">
    <Part title="Dein Zugang"><div className="rule"><Pair k="Konto">{u.mail}</Pair><Pair k="Rolle">{ROLE[u.role]}</Pair><Pair k="Sitzung">Endet nach 30 Minuten ohne Bedienung, spätestens nach 12 Stunden und beim Schließen des Tabs.</Pair></div><button className="btn mt-4" onClick={() => void leave()}>Abmelden</button></Part>
    <Factors />{may(4) && <Admins />}{may(4) && <Retention />}</div></>
}
function Factors() {
  const [l, setL] = useState<{ id: string; friendly_name?: string; created_at: string }[] | null>(null); const [f, setF] = useState<Factor | null>(null); const [code, setCode] = useState(''); const [del, setDel] = useState<string | null>(null); const { run, busy } = useDo(); const load = async () => setL((await sb.auth.mfa.listFactors()).data?.totp ?? []); useEffect(() => { void load() }, [])
  return <Part title="Zweiter Faktor" sub="Freiwillig. Mit einem Gerät fragt die Anmeldung zusätzlich nach einem Code vom Handy." action={<button className="btn" disabled={busy} onClick={() => void run(async () => { setCode(''); setF(await enroll()) })}>Gerät hinzufügen</button>}><div className="rule">{l?.map(x => <div key={x.id} className="flex items-center gap-4 py-2.5"><span className="flex-1">{x.friendly_name || 'Authenticator-App'}<span className="sub block">Eingerichtet am {date(x.created_at)}</span></span><button className="btn bare" onClick={() => setDel(x.id)}>Entfernen</button></div>)}</div>
    {f && <Dialog title="Gerät hinzufügen" onClose={() => { void sb.auth.mfa.unenroll({ factorId: f.id }); setF(null) }}><p className="dim mb-5">Scanne den Code mit der Authenticator-App auf deinem Handy.</p><Pair2 f={f} /><Input label="Sechsstelliger Code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} set={v => setCode(v.replace(/\D/g, ''))} /><div className="flex justify-end"><button className="btn main" disabled={busy || code.length !== 6} onClick={() => void run(async () => { await verify(code, f.id); setF(null); await load() }, 'Gerät hinzugefügt')}>Bestätigen</button></div></Dialog>}
    {del && <Confirm title="Gerät entfernen" danger action="Entfernen" text="Codes von diesem Gerät gelten danach nicht mehr. Ohne ein weiteres Gerät reichen dann E-Mail und Passwort." onYes={async () => { const { error } = await sb.auth.mfa.unenroll({ factorId: del }); if (error) throw error; await load() }} onClose={() => setDel(null)} />}</Part>
}
function Admins() {
  const { data, err, load } = useApi<{ rows: U[] }>('users', { only: 'role', take: 100, sort: 'mail', dir: 'asc' }); const [add, setAdd] = useState(false)
  return <Part title="Zugriff auf die Verwaltung" sub="Neue Konten haben nie automatisch Zugriff." action={<button className="btn" onClick={() => setAdd(true)}>Person hinzufügen</button>}>{!data ? <State err={err} load={load} /> : <Table rows={data.rows} open={u => go(`nutzer/${u.id}`)} cols={[{ k: 'm', label: 'Konto', cell: u => u.mail }, { k: 'r', label: 'Rolle', r: true, cell: u => ROLE[u.role!] }]} />}
    {add && <Dialog title="Person hinzufügen" onClose={() => setAdd(false)}><p className="dim mb-4">Die Person braucht ein RØK-Konto. Wähle sie aus und vergib danach die Rolle.</p><Picker ids={[]} set={i => { setAdd(false); go(`nutzer/${i[0]}`) }} /></Dialog>}</Part>
}
function Retention() {
  const { data } = useApi<{ retention: { events: number; errors: number; audit: number; feedback: number } }>('system'); return data ? <Keep r={data.retention} /> : null
}
function Keep({ r }: { r: { events: number; errors: number; audit: number; feedback: number } }) {
  const [e, setE] = useState(String(r.events)); const [x, setX] = useState(String(r.errors)); const [a, setA] = useState(String(r.audit)); const [ask, setAsk] = useState(false)
  return <Part title="Aufbewahrung" sub="In Tagen. Älteres wird automatisch gelöscht."><div className="grid sm:grid-cols-3 gap-x-4"><Input label="Nutzungsstatistik" type="number" min={30} max={730} value={e} set={setE} hint="30 bis 730" /><Input label="Fehlerberichte" type="number" min={7} max={365} value={x} set={setX} hint="7 bis 365" /><Input label="Protokoll" type="number" min={90} max={3650} value={a} set={setA} hint="90 bis 3650" /></div><p className="sub mb-4">Feedback wird nach {r.feedback} Tagen gelöscht.</p><button className="btn" onClick={() => setAsk(true)}>Übernehmen</button>{ask && <Confirm title="Aufbewahrung ändern" action="Übernehmen" danger text="Kürzere Fristen löschen ältere Daten sofort und endgültig." onYes={() => call('retention', { events: Number(e) || 395, errors: Number(x) || 90, audit: Number(a) || 730 })} onClose={() => setAsk(false)} />}</Part>
}
