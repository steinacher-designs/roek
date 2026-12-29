/* Echte Bluetooth-Verbindung über Web Bluetooth. Gibt es in Chrome und Edge (Windows, Mac, Android) und am iPhone nur in Browsern wie Bluefy, nicht in Safari.
   Dienst: Nordic UART, wie ihn Espruino anbietet. */
import { makeFlow } from './flow.js'
const UART = '6e400001-b5a3-f393-e0a9-e50e24dcca9e', RX = '6e400002-b5a3-f393-e0a9-e50e24dcca9e', TX = '6e400003-b5a3-f393-e0a9-e50e24dcca9e'
export const NAMES = ['ROEK', 'Espruino', 'F07']
export const supported = () => typeof navigator !== 'undefined' && !!navigator.bluetooth?.requestDevice
/** Öffnet die Geräteauswahl des Browsers. Muss direkt aus einem Fingertipp heraus aufgerufen werden. */
export const choose = () => navigator.bluetooth.requestDevice({ filters: NAMES.map(namePrefix => ({ namePrefix })), optionalServices: [UART] })
/** Schon erlaubte Geräte, falls der Browser das kann */
export const known = async () => { try { return (await navigator.bluetooth?.getDevices?.()) ?? [] } catch { return [] } }
export async function open(device, { onText, onClose }) {
  const g = await device.gatt.connect(); const s = await g.getPrimaryService(UART); const rx = await s.getCharacteristic(RX); const tx = await s.getCharacteristic(TX)
  const flow = makeFlow(t => { const b = Uint8Array.from(t, c => c.charCodeAt(0) & 255); return rx.writeValueWithoutResponse ? rx.writeValueWithoutResponse(b) : rx.writeValue(b) })
  const closed = () => { device.removeEventListener('gattserverdisconnected', closed); onClose() }; device.addEventListener('gattserverdisconnected', closed)
  tx.addEventListener('characteristicvaluechanged', e => { const v = e.target.value; const t = flow.filter(String.fromCharCode(...new Uint8Array(v.buffer, v.byteOffset, v.byteLength))); if (t) onText(t) }); await tx.startNotifications()
  return { write: flow.write, close: () => device.gatt.disconnect() }
}
