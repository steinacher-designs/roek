import { useEffect, useRef, useState } from 'react'
import { Wordmark } from '../../src/ui/brand'
import { Qr } from '../../src/ui/qr'
import { enter, leave, notice, proceed, sb, type Stage } from './api'
import { Input, msg, useStore } from './ui'

const say = (e: unknown) => { const m = msg(e); return /invalid login/i.test(m) ? 'E-Mail oder Passwort stimmt nicht.' : /invalid totp|code/i.test(m) ? 'Der Code stimmt nicht. Bitte nimm den aktuellen aus deiner App.' : /rate limit|too many/i.test(m) ? 'Zu viele Versuche. Bitte warte ein paar Minuten.' : /banned/i.test(m) ? 'Dieses Konto ist gesperrt.' : /not confirmed/i.test(m) ? 'Bitte bestätige zuerst deine E-Mail-Adresse.' : /fetch|network|load failed/i.test(m) ? 'Keine Verbindung zum Server.' : m }
/** Prüft den Code gegen alle eingerichteten Geräte */
export async function verify(code: string, only?: string) {
  const ids = only ? [only] : ((await sb.auth.mfa.listFactors()).data?.totp ?? []).map(f => f.id); if (!ids.length) throw new Error('Kein zweiter Faktor eingerichtet.')
  let err: unknown; for (const factorId of ids) { const r = await sb.auth.mfa.challengeAndVerify({ factorId, code }); if (!r.error) return; err = r.error } throw err
}
/** Neues Gerät anlegen. Angefangene, nie bestätigte Versuche werden vorher entfernt. */
export async function enroll() {
  const { data: l } = await sb.auth.mfa.listFactors(); for (const f of l?.all ?? []) if (f.status !== 'verified') await sb.auth.mfa.unenroll({ factorId: f.id })
  const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp', issuer: 'RØK Admin', friendlyName: `Gerät ${new Date().toLocaleString('de-AT')}` }); if (error) throw error; return { id: data.id, uri: data.totp.uri, secret: data.totp.secret }
}
export type Factor = Awaited<ReturnType<typeof enroll>>
export const Pair2 = ({ f }: { f: Factor }) => <div className="mb-5"><Qr text={f.uri} size={176} /><details className="mt-3"><summary className="sub cursor-pointer">Schlüssel von Hand eingeben</summary><p className="mono mt-2 break-all select-all">{f.secret}</p></details></div>
export function Login({ stage }: { stage: Stage }) {
  const why = useStore(notice); const [mail, setMail] = useState(''); const [pw, setPw] = useState(''); const [code, setCode] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [f, setF] = useState<Factor | null>(null); const once = useRef(false)
  const run = async (g: () => Promise<unknown>) => { if (busy) return; setErr(''); setBusy(true); try { await g() } catch (e) { setErr(say(e)); setCode('') } finally { setBusy(false) } }
  useEffect(() => { if (stage === 'enroll' && !once.current) { once.current = true; void run(async () => setF(await enroll())) } }, [])
  const check = (c: string) => run(async () => { await verify(c, stage === 'enroll' ? f!.id : undefined); await enter(true) })
  return <main className="min-h-dvh grid place-items-center px-6 py-12"><div className="w-full max-w-[344px]">
    <div className="flex items-center gap-3 mb-10"><Wordmark height={20} /><span className="sub">Admin</span></div>
    {stage === 'login' ? <form onSubmit={e => { e.preventDefault(); void run(async () => { const { error } = await sb.auth.signInWithPassword({ email: mail.trim(), password: pw }); if (error) throw error; setPw(''); notice.set(''); await proceed() }) }}>
      <h1 className="mb-6">Anmelden</h1>{why && !err && <p className="dim mb-5" role="status">{why}</p>}
      <Input label="E-Mail" type="email" name="email" autoComplete="username" value={mail} set={setMail} required autoFocus /><Input label="Passwort" type="password" name="password" autoComplete="current-password" value={pw} set={setPw} required />
      {err && <p className="mb-4 text-[var(--rust)]" role="alert">{err}</p>}<button className="btn main w-full !h-10" disabled={busy}>{busy ? 'Einen Moment' : 'Weiter'}</button></form>
      : <form onSubmit={e => { e.preventDefault(); void check(code) }}>
        <h1 className="mb-3">{stage === 'enroll' ? 'Zweiten Faktor einrichten' : 'Code eingeben'}</h1><p className="dim mb-6 leading-relaxed">{stage === 'enroll' ? 'Scanne den Code mit einer Authenticator-App, zum Beispiel der Passwörter-App am iPhone. Ohne zweiten Faktor bleibt die Verwaltung gesperrt.' : 'Öffne deine Authenticator-App und gib den sechsstelligen Code für RØK Admin ein.'}</p>
        {stage === 'enroll' && f && <Pair2 f={f} />}
        {(stage === 'code' || f) && <><Input label="Sechsstelliger Code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} className="field mono !text-[20px] !tracking-[.3em]" value={code} set={v => { const c = v.replace(/\D/g, ''); setCode(c); if (c.length === 6) void check(c) }} autoFocus /></>}
        {err && <p className="mb-4 text-[var(--rust)]" role="alert">{err}</p>}
        <div className="flex gap-2"><button type="button" className="btn !h-10" onClick={() => void leave()}>Abbrechen</button><button className="btn main flex-1 !h-10" disabled={busy || code.length !== 6}>{busy ? 'Einen Moment' : 'Bestätigen'}</button></div></form>}
  </div></main>
}
