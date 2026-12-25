import { useState } from 'react'
import { bot, TEST_CODE, TEST_NAME } from '../lib/duodemo'
import { explain } from '../lib/cloud'
import type { Social } from '../lib/social'
import { active } from '../lib/active'
import { Row, Rows, Section, Sheet } from './kit'
import { confirmDelete, go, toast } from './store'

/** Nur in der Demo: den Testpartner steuern und wieder löschen */
export default function DemoPartner({ s }: { s: Social }) {
  const [open, setOpen] = useState(false); const [busy, setBusy] = useState(false); const duo = !!s.duo; const run = s.battles.filter(b => b.status === 'active')
  const act = (f: () => Promise<unknown>, ok: string) => async () => { if (busy) return; setBusy(true); try { await f(); setOpen(false); toast(ok) } catch (e) { toast(explain(e)) } finally { setBusy(false) } }
  const remove = async () => { setOpen(false); if (!(await confirmDelete('Testpartner löschen?', 'Duo, Battles und Nachrichten der Demo verschwinden. Deine richtige App ist davon nicht betroffen.', 'Löschen'))) return; try { await bot.remove(); toast('Testpartner gelöscht'); go('/', true) } catch (e) { toast(explain(e)) } }
  return <><Section title="Nur in der Demo"><Rows><Row label={TEST_NAME} sub={duo ? 'Etwas tun lassen' : `Nimmt Einladungen von selbst an. Eigener Code: ${TEST_CODE.slice(0, 4)}-${TEST_CODE.slice(4)}`} chevron onClick={() => setOpen(true)} /><Row danger label="Testpartner löschen" onClick={() => void remove()} /></Rows></Section>
    {open && <Sheet title={TEST_NAME} sub="Keine echte Person, alles bleibt in diesem Browser" onClose={() => setOpen(false)}><div className="rows -mx-[18px]">
      <Row label="Trainieren lassen" sub="Deine versiegelten Nachrichten an ihn gehen dabei auf" onClick={act(() => bot.train(), 'Testpartner hat trainiert')} />
      {duo && !s.duo!.live && !active.get() && <Row label="Zum Training einladen lassen" sub="Du bekommst die Einladung unter Duo" onClick={act(() => bot.invite(), 'Testpartner lädt dich ein')} />}
      {duo && <Row label="Nachricht schicken lassen" sub="Der Brief geht gleich auf" onClick={act(() => bot.letter(), 'Nachricht kommt')} />}
      {duo && <Row label="Dich herausfordern lassen" sub="Zu einem Battle über sieben Tage" onClick={act(() => bot.challenge(), 'Testpartner fordert dich heraus')} />}
      {!!run.length && <Row label="Laufendes Battle jetzt entscheiden" sub="Springt ans Ende, damit du das Ergebnis siehst" onClick={act(() => bot.endBattles(run), 'Battle ist entschieden')} />}
    </div></Sheet>}</>
}
