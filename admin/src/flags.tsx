import { useState } from 'react'
import { call } from './api'
import { Area, Confirm, Drawer, Head, Input, may, Part, Select, State, Switch, Table, time, useApi, useDo } from './ui'
import { Mark2, Picker } from './users'
type Mode = 'all' | 'accounts' | 'beta' | 'percent'
interface F { key: string; on_: boolean; mode: Mode; pct: number; users: string[]; mails: { id: string; mail: string }[]; updated_at: string }
interface D { rows: F[]; maintenance: { on: boolean; text: string }; betas: number }
const N: [string, string, string][] = [['duo', 'DUO', 'Verbindung, gemeinsames Training und Ziele'], ['battle', 'BATTLE', 'Duelle zwischen zwei Personen'], ['foryou', 'FOR YOU', 'Persönliche Nachrichten im DUO'], ['scanner', 'Scanner', 'Handschriftliche Pläne einlesen'], ['garmin', 'Garmin', 'Verbindung und Abgleich'], ['strava', 'Strava', 'Verbindung und Abgleich'], ['recaps', 'Rückblicke', 'Monats- und Jahresrückblick'], ['beta', 'Neue Beta-Funktionen', 'Inhalte und Funktionen im Kanal Beta'], ['signup', 'Registrierung', 'Neue Konten in der App anlegen']]
const who = (f: F, d: D) => !f.on_ ? 'Für niemanden' : f.mode === 'all' ? 'Für alle' : f.mode === 'beta' ? `Beta-Gruppe, ${d.betas} ${d.betas === 1 ? 'Konto' : 'Konten'}` : f.mode === 'percent' ? `${f.pct} Prozent` : `${f.users.length} ${f.users.length === 1 ? 'Konto' : 'Konten'}`
export function Flags() {
  const { data: d, err, load } = useApi<D>('flags', {}, 60e3); const [k, setK] = useState<string | null>(null); const f = d?.rows.find(x => x.key === k)
  return <><Head title="Funktionen" sub="Wer welche Funktion sieht. Trainings aufzeichnen geht immer, auch offline und bei Wartung." />{!d ? <State err={err} load={load} /> : <>
    <Table rows={N.flatMap(([key, l, s]) => { const x = d.rows.find(y => y.key === key); return x ? [{ id: key, l, s, x }] : [] })} open={may(3) ? r => setK(r.id) : undefined} cols={[{ k: 'n', label: 'Funktion', cell: r => <>{r.l}<div className="sub">{r.s}</div></> }, { k: 'w', label: 'Freigegeben', cell: r => <Mark2 c={!r.x.on_ ? 'var(--rust)' : r.x.mode === 'all' ? 'var(--sage)' : 'var(--sand)'}>{who(r.x, d)}</Mark2> }, { k: 'u', label: 'Geändert', r: true, small: true, cell: r => <span className="sub">{time(r.x.updated_at)}</span> }]} />
    <p className="sub mt-4 max-w-[76ch]">Geräte übernehmen Änderungen beim nächsten Öffnen mit Internet. Ohne Internet gilt der letzte bekannte Stand.</p><Maintenance m={d.maintenance} done={load} /></>}{f && d && <Edit f={f} d={d} close={() => setK(null)} done={load} />}</>
}
function Edit({ f, d, close, done }: { f: F; d: D; close: () => void; done: () => void }) {
  const [, l, s] = N.find(n => n[0] === f.key)!; const [on, setOn] = useState(f.on_); const [mode, setMode] = useState<Mode>(f.mode); const [pct, setPct] = useState(String(f.pct)); const [ids, setIds] = useState(f.users); const [sure, setSure] = useState(false); const less = f.on_ && (!on || (f.mode === 'all' && mode !== 'all')); const save = () => call('flag.save', { key: f.key, on, mode, pct: Math.max(0, Math.min(100, Math.round(Number(pct) || 0))), users: ids }).then(() => { done(); close() }); const { run, busy } = useDo()
  return <Drawer title={l} sub={s} onClose={close} footer={<><button className="btn" onClick={close}>Abbrechen</button><button className="btn main" disabled={busy} onClick={() => (less ? setSure(true) : void run(save, 'Geändert'))}>Übernehmen</button></>}>
    <div className="flex items-center gap-4 mb-7"><span className="flex-1">Eingeschaltet</span><Switch label={`${l} eingeschaltet`} on={on} set={setOn} /></div>
    {on && f.key !== 'signup' && <><Select<Mode> label="Freigeben für" value={mode} set={setMode} options={[['all', 'Alle'], ['beta', `Beta-Gruppe (${d.betas})`], ['accounts', 'Ausgewählte Konten'], ['percent', 'Einen Teil in Prozent']]} />{mode === 'percent' && <Input label="Anteil in Prozent" type="number" min={0} max={100} inputMode="numeric" value={pct} set={setPct} hint="Wer dabei ist, bleibt es auch, wenn du den Anteil später erhöhst." />}{mode === 'accounts' && <Picker ids={ids} set={setIds} known={f.mails} />}</>}
    {f.key === 'signup' && <p className="sub">Bestehende Konten bleiben unberührt. RØK funktioniert weiter ohne Konto.</p>}
    {sure && <Confirm title={on ? 'Freigabe einschränken' : `${l} ausschalten`} danger action={on ? 'Einschränken' : 'Ausschalten'} text={f.key === 'signup' ? 'Danach kann niemand ein neues Konto anlegen.' : 'Wer die Funktion verliert, sieht sie beim nächsten Öffnen nicht mehr. Vorhandene Daten bleiben erhalten.'} onYes={save} onClose={() => setSure(false)} />}
  </Drawer>
}
function Maintenance({ m, done }: { m: D['maintenance']; done: () => void }) {
  const [text, setText] = useState(m.text); const [ask, setAsk] = useState(false)
  return <Part title="Wartung" sub="Zeigt einen Hinweis in der App und pausiert Abgleich und DUO. Trainieren geht weiter." className="mt-12 max-w-[640px]"><div className="mb-3"><Mark2 c={m.on ? 'var(--sand)' : 'var(--sage)'}>{m.on ? 'Wartung ist eingeschaltet' : 'Normalbetrieb'}</Mark2></div>{may(3) && <><Area label="Hinweistext" value={text} set={setText} maxLength={300} placeholder="Zum Beispiel: Wir sind bis 18 Uhr zurück." /><button className={`btn ${m.on ? 'main' : 'rust'}`} onClick={() => setAsk(true)}>{m.on ? 'Wartung beenden' : 'Wartung einschalten'}</button></>}
    {ask && <Confirm title={m.on ? 'Wartung beenden' : 'Wartung einschalten'} danger={!m.on} action={m.on ? 'Beenden' : 'Einschalten'} text={m.on ? 'Abgleich und DUO laufen beim nächsten Öffnen wieder.' : <>Alle Geräte pausieren beim nächsten Öffnen den Abgleich. Neues sammelt sich am Gerät und wird danach nachgeholt.</>} onYes={async () => { await call('maintenance', { on: !m.on, text }); done() }} onClose={() => setAsk(false)} />}</Part>
}
