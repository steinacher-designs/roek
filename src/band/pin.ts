/** PIN von der Verpackung. Im Quelltext steht nur der Prüfwert. Das ist eine Hürde fürs Einschalten, kein Schutz für Daten. */
const CHECK = '4edc30fb0ada77a08557629e8bc270b20f271bf7ca68519a490b2009bc4df59a'
export async function pinOk(pin: string): Promise<boolean> {
  const e = new TextEncoder(); const key = await crypto.subtle.importKey('raw', e.encode(pin.trim().toLowerCase()), 'PBKDF2', false, ['deriveBits'])
  const b = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: e.encode('roek-band'), iterations: 200000 }, key, 256); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('') === CHECK
}
