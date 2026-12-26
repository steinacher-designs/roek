import { useState } from 'react'
import { useData } from '../lib/data'
import { consent } from '../lib/usage'
import { privacy, pull, setPrivacy } from '../lib/remote'
import { Btn, Row, Rows, Section, Sheet, ToggleRow } from '../ui/kit'
import { go, toast, useStore } from '../ui/store'

/** Was bei eingeschalteter Statistik gezählt wird, vollständig */
const LIST = ['App geöffnet, Uhrzeit und Wochentag', 'Einrichtung und Konto abgeschlossen', 'Training begonnen, beendet oder verworfen, mit Sportart und Dauer in Minuten', 'Welche mitgelieferte Vorlage verwendet wurde, eigene nur als „eigene“', 'Scanner, Duo, Battle, For you. und Rückblick verwendet', 'Garmin oder Strava verbunden, Feedback abgeschickt', 'App-Version, Betriebssystem, Browser, Gerätetyp und ob RØK installiert ist', 'Eine zufällige Kennung, damit ein Gerät nicht doppelt zählt']
export function PrivacyPage() {
  const p = useStore(privacy); const s = useData().settings; const [info, setInfo] = useState(false)
  return <><p className="text-[var(--ink-2)] leading-relaxed px-1 mb-4">RØK funktioniert ohne Konto und ohne Statistik. Alles hier lässt sich jederzeit ändern.</p>
    <Rows><ToggleRow label="Nutzungsstatistik" sub="Zeigt, welche Funktionen gebraucht werden" on={p.stats} set={stats => void consent({ stats }).then(() => toast(stats ? 'Danke, eingeschaltet' : 'Ausgeschaltet und gelöscht'))} /><ToggleRow label="Fehlerberichte" sub="Technische Meldung ohne persönliche Angaben" on={p.reports} set={reports => void consent({ reports })} /><Row label="Was genau wird gezählt?" onClick={() => setInfo(true)} /></Rows>
    <Section title="Beim Öffnen"><Rows><ToggleRow label="Neuigkeiten abrufen" sub="Nachrichten, neue Übungen und Funktionen vom RØK Server" on={p.online} set={online => void setPrivacy({ online }).then(() => { if (online) void pull(s, true) })} /></Rows><p className="sub mt-2 px-1">Übertragen wird dabei die App-Version. Mit Konto speichert der Server zusätzlich, wann und mit welcher Version du zuletzt da warst.</p></Section>
    <Section title="Deine Daten"><Rows><Row label="Sichern, Export und Löschen" onClick={() => go('/einstellungen/daten')} /><Row label="Konto und Verbindungen" onClick={() => go('/verbindungen')} /></Rows></Section>
    {info && <Sheet title="Was gezählt wird" onClose={() => setInfo(false)}><ul className="grid gap-2.5 leading-snug">{LIST.map(x => <li key={x} className="flex gap-3"><span className="w-[5px] h-[5px] rounded-full bg-[var(--accent)] mt-[8px] shrink-0" />{x}</li>)}</ul><p className="text-[var(--ink-2)] mt-5 leading-relaxed">Nie übertragen werden Übungen, Gewichte, Körperwerte, Fotos, Notizen, Nachrichten oder Eingaben. Die Statistik ist nicht mit deinem Konto verknüpft. Gespeichert wird auf dem Server in Frankfurt, höchstens zwei Jahre. Beim Ausschalten wird alles gelöscht, was dieses Gerät gesendet hat.</p></Sheet>}</>
}
/** Einmalige, neutrale Frage auf der Startseite */
export function ConsentCard() {
  return <div className="glass px-5 py-5 mt-4" role="region" aria-label="Nutzungsstatistik"><p className="h3">RØK verbessern?</p><p className="text-[var(--ink-2)] mt-1.5 leading-relaxed">Eine freiwillige Statistik zeigt, welche Funktionen gebraucht werden. Übungen, Gewichte und Körperwerte gehören nicht dazu.</p><div className="grid grid-cols-2 gap-2 mt-4"><Btn sm kind="soft" onClick={() => void consent({ stats: false })}>Nein danke</Btn><Btn sm kind="soft" onClick={() => void consent({ stats: true, reports: true }).then(() => toast('Danke, eingeschaltet'))}>Einschalten</Btn></div><button className="link mt-3 min-h-[36px]" onClick={() => go('/einstellungen/datenschutz')}>Was wird gezählt?</button></div>
}
