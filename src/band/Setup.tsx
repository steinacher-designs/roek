import { useState } from 'react'
import { need } from '../ui/consent'
import { Btn, Sheet, Text } from '../ui/kit'
import { useStore } from '../ui/store'
import { band, canBluetooth, connect, disconnect, pair, saved } from './store'

/** Der einzige Weg zum Verbinden: suchen, Code eingeben, fertig. Zeigt immer nur den nächsten Schritt. */
export function Setup({ onClose }: { onClose: () => void }) {
  const b = useStore(band); const v = useStore(saved); const [code, setCode] = useState(''); const ble = canBluetooth(); const p = b.demo ? 'off' : b.phase; const step = p === 'on' ? 3 : p === 'code' ? 2 : 1
  const shut = () => { if (p === 'connecting' || p === 'code') disconnect(); onClose() }; const start = async () => { await need('health'); void connect() }
  const foot = !ble ? <Btn className="w-full" onClick={shut}>Verstanden</Btn> : p === 'on' ? <Btn className="w-full" onClick={shut}>Fertig</Btn> : p === 'code' ? <Btn className="w-full" disabled={code.trim().length !== 4} onClick={() => void pair(code.trim())}>Koppeln</Btn> : <Btn className="w-full" disabled={p === 'connecting'} onClick={() => void start()}>{p === 'connecting' ? 'Wird verbunden' : b.error ? 'Noch einmal versuchen' : 'Armband suchen'}</Btn>
  return <Sheet title={p === 'on' ? 'Verbunden' : p === 'code' ? 'Code eingeben' : v.key ? 'Armband verbinden' : 'Armband einrichten'} onClose={shut} footer={foot}>{ble && <div className="grid grid-cols-3 gap-1.5 mb-5" role="img" aria-label={`Schritt ${step} von 3`}>{[1, 2, 3].map(i => <span key={i} className="h-[2px] rounded-full transition-colors duration-500" style={{ background: i <= step ? 'var(--accent)' : 'rgba(255,255,255,.12)' }} />)}</div>}
    {!ble ? <div className="grid gap-3 leading-relaxed"><p>Dieser Browser kann keine Bluetooth-Geräte verbinden.</p><p>Am iPhone öffnest du RØK dafür im kostenlosen Browser Bluefy und meldest dich mit demselben Konto an. Auf Android und am Computer geht es mit Chrome oder Edge.</p></div>
      : p === 'on' ? <p className="leading-relaxed">{b.syncing != null ? 'Deine Werte werden gerade geholt.' : 'Ab jetzt kommen deine Werte von selbst.'}</p>
      : p === 'code' ? <form onSubmit={e => { e.preventDefault(); if (code.trim().length === 4) void pair(code.trim()) }}><Text label="Code vom Armband" placeholder="4 Ziffern" inputMode="numeric" maxLength={4} value={code} set={setCode} /></form>
      : <p className="leading-relaxed">Leg das Armband neben dein Handy und berühre es kurz.</p>}
    {b.error && p === 'off' && <p role="alert" className="sub leading-relaxed mt-4">{b.error}</p>}</Sheet>
}
