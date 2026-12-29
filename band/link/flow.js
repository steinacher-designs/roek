/* Senden in kleinen Stücken mit Rücksicht auf den Empfänger. Espruino schickt 0x13, wenn sein Zwischenspeicher voll wird, und 0x11, sobald es weitergehen kann. */
export function makeFlow(send, size = 20) {
  let hold = false; let go = () => {}; let q = Promise.resolve(); let since = 0
  const free = async () => { while (hold && Date.now() - since < 4000) await new Promise(r => { go = r; setTimeout(r, 250) }); hold = false }
  return {
    /** Nimmt Empfangenes entgegen und gibt es ohne die Steuerzeichen zurück */
    filter: s => { for (const c of s) { if (c === '\x13') { hold = true; since = Date.now() } else if (c === '\x11') { hold = false; go() } } return s.replace(/[\x11\x13]/g, '') },
    write: text => (q = q.catch(() => {}).then(async () => { for (let i = 0; i < text.length; i += size) { await free(); await send(text.slice(i, i + size)) } })),
  }
}
