// Prüft den Installer gegen ein echtes Espruino am PC (Konsole über Ein- und Ausgabe statt Bluetooth).
// Aufruf: node band/tests/installer.mjs <espruino-f07min> <espruino_…_minimal_app.bin>
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { makeFlow } from '../link/flow.js'
import { Console, genuine, identify, install, problems, remove } from '../installer/install.js'
const b = JSON.parse(readFileSync(new URL('../firmware/build/bundle.json', import.meta.url))); let bad = 0; const ok = (n, v) => { console.log((v ? 'OK   ' : 'FEHL ') + n); if (!v) bad++ }
const [bin, app] = process.argv.slice(2); {
  const dir = '/tmp/band/inst'; rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true }); if (app) { const f = Buffer.alloc(512 * 1024, 255); readFileSync(app).copy(f, 0x1c000); writeFileSync(dir + '/espruino.flash', f) }
  const p = spawn(bin, [], { cwd: dir }); const flow = makeFlow(async t => { p.stdin.write(t); await new Promise(r => setTimeout(r, 2)) }); // Strg-C beendet nur am PC das ganze Programm
  const c = new Console(t => flow.write(t.replace(/\x03/g, '')), 0x10000000); p.stdout.on('data', d => c.rx(flow.filter(d.toString('latin1')))); await new Promise(r => setTimeout(r, 1500)); console.log('==', bin.split('/').pop())
  const i = await identify(c); console.log(JSON.stringify(i)); ok('fremdes Gerät wird abgelehnt', problems(i, 40000).some(x => x.includes('nicht als F07'))); ok('F07 wird angenommen', problems({ ...i, board: 'F07' }, 40000).length === 0); ok('andere Fassung wird abgelehnt', problems({ ...i, board: 'F07', ver: '2v10.215' }, 1).length === 1)
  if (bin.includes('min')) await c.run('E.sum=undefined;return 1'); let e = null; try { await c.run('return gibtsNicht.x') } catch (x) { e = x } ok('Fehler vom Gerät kommt an', /gibtsNicht/.test(e?.message))
  const ref = JSON.parse(readFileSync(new URL('../installer/espruino-f07-minimal.json', import.meta.url))); ok('Vergleich erkennt die geprüfte Fassung', await genuine(c, ref) === true); ok('und eine veränderte', await genuine(c, { ...ref, sums: ref.sums.map((x, i) => i === 70 ? x + 1 : x) }) === false)
  await c.run('E.kickWatchdog=function(){};return 1'); let last = 0; await install(c, b, x => { last = x }); ok('alles übertragen und geprüft', Math.abs(last - 1) < 1e-9); ok('alle Dateien da', (await c.run('return require("Storage").list().length')) === Object.keys(b.files).length)
  const w = c.write; let n = 0; c.write = s => w(++n % 25 === 0 ? s.replace(/atob\("(.)(.)/, 'atob("$2') : s); await install(c, b); ok('verlorene Zeichen werden bemerkt und nachgesendet', (await c.run('return require("Storage").read(".bootcde")?1:0')) === 1)
  n = 0; e = null; c.write = s => (++n > 60 ? Promise.reject(new Error('Verbindung verloren')) : w(s)); try { await install(c, b) } catch (x) { e = x } c.write = w; ok('Abbruch mittendrin: Start bleibt aus', /verloren/.test(e?.message) && (await c.run('return require("Storage").read(".bootcde")?1:0')) === 0)
  await install(c, b); ok('neuer Versuch klappt', (await c.run('return require("Storage").read(".bootcde")?1:0')) === 1); ok('Entfernen räumt alles weg', (await remove(c)) === 0); p.kill()
}
process.exit(bad ? 1 : 0)
