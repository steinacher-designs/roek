/* Einrichten des Armbands über die Espruino-Konsole. Nur für Geräte, die sich selbst als F07 mit Espruino ausweisen.
   Der Bootloader wird gelesen, aber nie beschrieben. */
export class Console {
  /** @param {(s: string) => void | Promise<void>} write */
  constructor(write, base = 0) { this.base = base; this.write = write; this.buf = ''; this.job = null; this.n = 0 }
  rx(s) { this.buf = (this.buf + s).slice(-20000); const j = this.job; if (!j) return; const a = this.buf.indexOf('<#' + j.id + '#'); const b = a < 0 ? -1 : this.buf.indexOf('#' + j.id + '#>', a); if (b < 0) return; const t = this.buf.slice(a + 3 + String(j.id).length, b).replace(/[\r\n]/g, ''); this.buf = ''; this.job = null; clearTimeout(j.t); try { const v = JSON.parse(t); if (v && v.err) j.rej(new Error(v.err)); else j.res(v?.v) } catch { j.rej(new Error('Unverständliche Antwort')) } }
  /** Führt eine Zeile aus und liefert ihr Ergebnis. Ohne Antwort folgt ein Fehler. */
  run(code, ms = 8000) {
    if (this.job) return Promise.reject(new Error('Es läuft noch ein Befehl')); const id = ++this.n % 90 + 10
    return new Promise((res, rej) => { const t = setTimeout(() => { this.job = null; rej(new Error('Das Gerät antwortet nicht')) }, ms); this.job = { id, res, rej, t }; this.buf = ''; Promise.resolve(this.write(`\x10(function(){var r;try{r={v:(function(){${code}})()}}catch(e){r={err:""+e}}print("<"+"#${id}#"+JSON.stringify(r)+"#${id}#"+">")})()\n`)).catch(e => { clearTimeout(t); this.job = null; rej(e) }) })
  }
}
/** Befehl, der sich gefahrlos wiederholen lässt. Geht unterwegs ein Zeichen verloren, wird er neu gesendet. */
async function sure(c, code, ms = 6000, tries = 5) { for (let n = 1; ; n++) try { return await c.run(code, ms) } catch (e) { if (n >= tries) throw e; await c.write('\x03\n'); await new Promise(r => setTimeout(r, 250)) } }
const mark = d => { let n = 0; for (let i = 0; i < d.length; i++) n += d.charCodeAt(i) * (i + 1); return n }
const RBC = s => { let c = 7; for (let i = 0; i < s.length; i += 64) c = (c * 31 + [...s.slice(i, i + 64)].reduce((a, x) => a + x.charCodeAt(0), 0) * (i / 64 % 251 + 1)) % 8388593; return c }
// Ohne E.sum: Das rechnet bei Bytes über 127 mit Vorzeichen
const SUM = 'function(s){var i,j,p,n,c=7;for(i=0;i<s.length;i+=64){p=s.substr(i,64);for(n=j=0;j<p.length;j++)n+=p.charCodeAt(j);c=(c*31+n*(i/64%251+1))%8388593}return c}'
const hex = n => '0x' + n.toString(16)
/** Nur lesen: Was ist das für ein Gerät? */
export async function identify(c) {
  await c.write('\x03'); await new Promise(r => setTimeout(r, 200)); const e = await c.run('var e=process.env,m=process.memory();return{board:e.BOARD,ver:e.VERSION,serial:e.SERIAL,vars:m.total,used:m.usage,free:require("Storage").getFree()}'); const boot = e.board === 'F07' ? await c.run('return [peek32(0x10001014),peek32(0x10001018)]') : null
  return { ...e, boot: boot ? hex(boot[0] >>> 0) : null, mbr: boot ? hex(boot[1] >>> 0) : null }
}
/** Voraussetzungen. Eine leere Liste heißt: Es darf weitergehen. */
export function problems(i, need) { const p = []; if (i.board !== 'F07') p.push(`Das Gerät meldet sich als „${i.board}“, nicht als F07.`); if (!/^2v05/.test(i.ver ?? '')) p.push(`Espruino ${i.ver} wird nicht unterstützt, nötig ist 2v05.107 in der kleinen Fassung.`); if (i.vars < 2500) p.push('Zu wenig Arbeitsspeicher.'); if (i.free < need) p.push(`Zu wenig freier Speicher: ${i.free} von ${need} Byte.`); return p }
/** Vergleicht das Espruino auf dem Armband Stück für Stück mit der geprüften Datei. Nur dann ist sicher, welcher Speicherbereich frei ist. */
export async function genuine(c, ref, progress = () => {}) { for (let i = 0; i < ref.sums.length; i++) { const l = Math.min(ref.step, ref.size - i * ref.step); if (await sure(c, `return (${SUM})(E.memoryArea(${c.base + ref.at + i * ref.step},${l}))`, 20000) !== ref.sums[i]) return false; progress((i + 1) / ref.sums.length) } return true }
/** Sensoren und Bauteile einzeln ansehen. Schreibt nichts in den Speicher. */
export const PARTS = [
  { id: 'acc', name: 'Bewegungssensor', ok: v => v === 0xf8 || v === 0xfa, text: v => (v === 0xf8 ? 'BMA222E oder BMA223 (0xF8)' : v === 0xfa ? 'BMA253 (0xFA)' : `Unbekannte Kennung ${hex(v)}`), code: 'D23.write(1);D18.write(1);D31.write(1);var A=new SPI();A.setup({sck:D19,miso:D22,mosi:D20,mode:0});return A.send([0x80,0],D18)[1]' },
  { id: 'bat', name: 'Akku', ok: v => v > 3 && v < 4.5, text: v => `${v.toFixed(2).replace('.', ',')} Volt`, code: 'return analogRead(D5)*4.2/0.18' },
  { id: 'chg', name: 'Ladekontakt', ok: v => v === 0 || v === 1, text: v => (v ? 'Am Strom' : 'Nicht am Strom'), code: 'pinMode(D13,"input");return D13.read()?1:0' },
  { id: 'key', name: 'Taste', ok: () => true, text: v => (v ? 'Berührt' : 'Nicht berührt'), code: 'pinMode(D26,"input");return D26.read()?1:0' },
  { id: 'hr', name: 'Pulssensor', ok: v => Math.abs(v[2] - v[0]) > 0.005 || Math.abs(v[3] - v[1]) > 0.005, text: v => `Licht aus ${v[0].toFixed(3)} und ${v[1].toFixed(3)}, an ${v[2].toFixed(3)} und ${v[3].toFixed(3)}`, code: 'var a,b;D27.write(0);a=[analogRead(D28),analogRead(D30)];digitalPulse(D27,1,200);digitalPulse(D27,1,0);D27.write(1);b=[analogRead(D28),analogRead(D30)];D27.write(0);return a.concat(b)' },
  { id: 'vib', name: 'Vibration', ok: () => true, text: () => 'Angesteuert. Hat es kurz vibriert?', code: 'D25.write(1);setTimeout(function(){D25.write(0)},250);return 1' },
]
export async function testParts(c, each = () => {}) { const out = []; for (const p of PARTS) { let r; try { const v = await c.run(p.code); r = { id: p.id, name: p.name, value: v, ok: p.ok(v), text: p.text(v) } } catch (e) { r = { id: p.id, name: p.name, value: null, ok: false, text: e.message } } out.push(r); each(r) } return out }
/** Sicherung von Bootloader und Gerätedaten. Enthält nicht die ursprüngliche Herstellersoftware, die ist hier schon ersetzt. */
export async function backup(c, progress = () => {}) { const areas = [['bootloader', 0x7a000, 0x7e000], ['uicr', 0x10001000, 0x10001400], ['mbr', 0x7e000, 0x7f000]]; const total = areas.reduce((n, a) => n + a[2] - a[1], 0); let done = 0; const out = {}; for (const [n, a, z] of areas) { let s = ''; for (let o = a; o < z; o += 192) { const l = Math.min(192, z - o); s += atob(await sure(c, `return btoa(E.toString(require("Flash").read(${l},${o})))`)); done += l; progress(done / total) } out[n] = Uint8Array.from(s, x => x.charCodeAt(0)) } return out }
/* Fester Bereich, siehe firmware/board/f07.js: 27 Seiten ab 0x4b000, das Programm liegt ab Seite 13 */
const AREA = 0x4b000, PAGE = 4096
/** Dateien schreiben, einzeln prüfen und erst zum Schluss den Start scharf schalten */
export async function install(c, bundle, progress = () => {}) {
  const names = Object.keys(bundle.files).filter(n => n !== '.bootcde' && n !== 'rb.app'); const raw = Object.fromEntries(Object.entries(bundle.files).map(([n, b]) => [n, atob(b)])); const total = Object.values(raw).reduce((n, x) => n + x.length, 0); let done = 0; const app = raw['rb.app']; const at = c.base + AREA + 13 * PAGE; if (app.length > 7 * PAGE) throw new Error('Das Programm ist zu groß')
  const failed = async n => { await sure(c, 'require("Storage").erase(".bootcde");return 1').catch(() => {}); throw new Error(`${n} ist nicht richtig angekommen. Es wurde nichts gestartet, du kannst es einfach noch einmal versuchen.`) }
  // In Stücken schreiben. Jedes Stück bringt seine Prüfzahl mit und wird bei Störungen wiederholt.
  const send = async (d, read, write) => { for (let o = 0; o < d.length; o += 120) { const x = d.slice(o, o + 120); await sure(c, `var d=atob("${btoa(x)}"),i,n=0;for(i=0;i<d.length;i++)n+=d.charCodeAt(i)*(i+1);if(n!==${mark(x)})throw "Stoerung";if(${read(o)}===d)return 1;${write(o)};return 1`); done += x.length; progress(done / total) } }
  await sure(c, 'var S=require("Storage");S.erase(".bootcde");S.erase("rb.a");S.erase("rb.n");return 1')
  const file = async n => { const d = raw[n]; await sure(c, `require("Storage").erase("${n}");return 1`); await send(d, o => `require("Storage").read("${n}",${o},d.length)`, o => `require("Storage").write("${n}",d,${o},${d.length})`); const got = await sure(c, `var s=require("Storage").read("${n}");return s?[s.length,(${SUM})(s)]:null`, 40000); if (!got || got[0] !== d.length || got[1] !== RBC(d)) await failed(`Die Datei ${n}`) }
  for (const n of names) await file(n)
  for (let i = 0; i < 27; i++) await sure(c, `require("Flash").erasePage(${c.base + AREA + i * PAGE});return 1`)
  await send(app, o => `E.memoryArea(${at + o},d.length)`, o => `require("Flash").write(d,${at + o})`)
  for (let o = 0; o < app.length; o += 2048) { const x = app.slice(o, o + 2048); if (await sure(c, `return (${SUM})(E.memoryArea(${at + o},${x.length}))`, 20000) !== RBC(x)) await failed('Das Programm') }
  await sure(c, `var S=require("Storage");if(S.read("rb.a")!=="0,${app.length}")S.write("rb.a","0,${app.length}");return 1`); await file('.bootcde')
}
export const start = c => c.write('\x10setTimeout(function(){E.reboot()},500)\n')
/** RØK-Software und alle Messwerte entfernen. Espruino bleibt. */
export async function remove(c) { const n = await sure(c, 'var S=require("Storage");S.erase(".bootcde");S.list().forEach(function(n){if(n.substr(0,3)==="rb.")S.erase(n)});return S.list().length', 20000); for (let i = 0; i < 27; i++) await sure(c, `require("Flash").erasePage(${c.base + AREA + i * PAGE});return 1`); return n }
/** Lademodus zum Aufspielen einer anderen Software. Danach meldet sich das Gerät nur noch als DfuTarg. Nach fanoush/ds-d6, F07/README. */
export const loader = c => c.write('\x10E.setFlags({unsafeFlash:1});require("Flash").erasePage(0x7f000);setTimeout(function(){E.reboot()},500)\n')
