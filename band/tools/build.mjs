// Baut Firmware und Simulator. Aufruf: node band/tools/build.mjs
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { minify } from 'terser'
import ts from 'typescript'
import { OPTIONS } from './options.mjs'
const root = join(dirname(fileURLToPath(import.meta.url)), '..'); const rd = p => readFileSync(join(root, p), 'utf8'); const out = join(root, 'firmware/build'); mkdirSync(out, { recursive: true })
/* Eigene Umbenennung: Jeder Name im Quelltext bekommt genau einen kurzen Namen, der sonst nirgends vorkommt.
   So bleibt die Bedeutung exakt erhalten, und eine Fehlermeldung vom Armband lässt sich eindeutig zuordnen. */
const AB = 'abcdefghijklmnopqrstuvwxyzFGIJKLMNOPQRSTUVWXYZ'; const nth = n => { let r = ''; do { r = AB[n % AB.length] + r; n = Math.floor(n / AB.length) - 1 } while (n >= 0); return r }
function rename(code) {
  const f = ts.createSourceFile('a.js', code, ts.ScriptTarget.ES5, true, ts.ScriptKind.JS); const decl = new Set(); const uses = []
  const walk = n => { if ((ts.isVariableDeclaration(n) || ts.isParameter(n) || ts.isFunctionDeclaration(n) || ts.isFunctionExpression(n)) && n.name) decl.add(n.name.text); if (ts.isCatchClause(n) && n.variableDeclaration) decl.add(n.variableDeclaration.name.text); if (ts.isIdentifier(n) && !(ts.isPropertyAccessExpression(n.parent) && n.parent.name === n) && !(ts.isPropertyAssignment(n.parent) && n.parent.name === n)) uses.push(n); ts.forEachChild(n, walk) }; walk(f)
  const count = {}; for (const u of uses) if (decl.has(u.text)) count[u.text] = (count[u.text] ?? 0) + 1
  const taken = new Set(['do', 'if', 'in', 'of', 'is', 'as', ...uses.filter(u => !decl.has(u.text)).map(u => u.text)]); const map = new Map(); let i = 0
  for (const k of Object.keys(count).sort((x, y) => count[y] - count[x])) { let n; do n = nth(i++); while (taken.has(n)); map.set(k, n) }
  let out = code; for (const u of uses.sort((x, y) => y.getStart() - x.getStart())) if (map.has(u.text)) out = out.slice(0, u.getStart()) + map.get(u.text) + out.slice(u.getEnd()); return out
}
const small = async s => rename((await minify(s, { ...OPTIONS, toplevel: false, mangle: false })).code)
export const core = ['analyse', 'sense', 'core'].map(f => rd(`firmware/core/${f}.js`)).join('\n')
const assets = JSON.parse(rd('firmware/core/assets.json')); const ver = /VER = '([\d.]+)'/.exec(core)[1]
export const files = { ...Object.fromEntries(['x', 'l', 'k', 'm', 's'].map(k => ['rb.f' + k, assets[k]])), 'rb.logo': Buffer.concat([Buffer.from([assets.logo.w, assets.logo.h]), Buffer.from(assets.logo.b, 'base64')]).toString('base64') }
// Arbeitsspeicher sparen: Pins stehen direkt im Code statt in einer Tabelle, und die Namen der Schnittstelle H sind höchstens zwei Zeichen lang
const tight = src => { const pins = Object.fromEntries([.../var PIN = \{([^}]*)\}/.exec(src)[1].matchAll(/(\w+): (D\d+)/g)].map(m => [m[1], m[2]])); let t = src.replace(/var PIN = \{[^}]*\}/, '').replace(/\bPIN\.(\w+)/g, (_, k) => { if (!pins[k]) throw new Error('Pin ' + k); return pins[k] }); const names = ['planNew', 'planSet', 'hrNew', 'hrAdd', 'hrGet', 'timeOk', 'setTime', 'update', 'reboot', 'bench']; names.forEach((k, i) => { t = t.replace(new RegExp('\\bH\\.' + k + '\\b', 'g'), 'H.q' + i).replace(new RegExp('(?<![.\\w])' + k + ': ', 'g'), 'q' + i + ': ') }); return t }
// In einer Funktion, damit nichts mit dem Startschutz oder der Konsole zusammenstößt
const app = await small(tight('(function(){' + core + '\n' + rd('firmware/board/f07.js') + '})()')); const boot = await small(rd('firmware/board/boot.js'))
const RBC = new Function('E', rd('firmware/core/analyse.js') + ';return RBC')({ sum: s => [...s].reduce((a, c) => a + c.charCodeAt(0), 0) })
const all = { ...files, 'rb.app': Buffer.from(app, 'latin1').toString('base64'), '.bootcde': Buffer.from(boot, 'latin1').toString('base64') }
writeFileSync(join(out, 'app.js'), app); writeFileSync(join(out, 'boot.js'), boot)
writeFileSync(join(out, 'bundle.json'), JSON.stringify({ version: ver, check: RBC(app), files: all }))
// Derselbe Kern als Modul für Simulator und RØK. RØK bindet simulator/core.gen.js direkt ein.
writeFileSync(join(root, 'simulator/core.gen.js'), `/* Erzeugt von band/tools/build.mjs aus firmware/core. Nicht von Hand ändern. */\n/* eslint-disable */\nexport const VERSION = '${ver}'\nexport const SOURCE = '${createHash('sha256').update(core).digest('hex').slice(0, 16)}'\nexport const FONTS = ${JSON.stringify(Object.fromEntries(['x', 'l', 'k', 'm', 's'].map(k => [k, assets[k]])))}\nexport const LOGO = ${JSON.stringify(assets.logo)}\nexport function makeCore(H, E, setTimeout, setInterval, clearTimeout, clearInterval) {\n${(await minify(core, { ...OPTIONS, compress: false, mangle: false, format: { ascii_only: true, beautify: true, comments: false } })).code}\nreturn { app: RB(H), RBA: RBA, RBC: RBC, RBSteps: RBSteps, RBPulse: RBPulse, RBBeat: RBBeat }\n}\n`)
// Eine einzige Datei zum Öffnen im Browser
const strip = s => s.replace(/^import .*$/gm, '').replace(/^export (const|function|class)/gm, '$1'); const page = rd('simulator/page.html')
writeFileSync(join(root, 'simulator/roek-band-simulator.html'), page.replace('/*CODE*/', () => ['simulator/graphics.js', 'simulator/core.gen.js', 'simulator/device.js', 'link/client.js', 'simulator/product.js', 'simulator/page.js'].map(f => strip(rd(f))).join('\n').replace(/<\/script/g, '<\\/script')).replace('/*FONT*/', () => readFileSync(join(root, '../node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2')).toString('base64')))
// Einrichten am Computer, ebenfalls eine einzige Datei
const css = /\/\*FONT\*\//; const font = /@font-face[^}]*}/.exec(readFileSync(join(root, 'simulator/roek-band-simulator.html'), 'utf8'))?.[0] ?? ''
writeFileSync(join(root, 'installer/roek-band-einrichten.html'), rd('installer/page.html').replace('/*CODE*/', () => ['link/flow.js', 'link/bluetooth.js', 'installer/install.js', 'installer/page.js'].map(f => strip(rd(f)).replace(/^export (async function)/gm, '$1')).join('\n').replace('/*BUNDLE*/ null', () => JSON.stringify({ files: all })).replace('/*REF*/ null', () => JSON.stringify(JSON.parse(rd('installer/espruino-f07-minimal.json')))).replace(/<\/script/g, '<\\/script')).replace(css, () => font))
for (const f of ['simulator/roek-band-simulator.html', 'installer/roek-band-einrichten.html']) { const e = ts.transpileModule(/<script type="module">([^]*)<\/script>/.exec(rd(f))[1], { reportDiagnostics: true, compilerOptions: { target: ts.ScriptTarget.ES2022, allowJs: true }, fileName: 'a.js' }).diagnostics; if (e.length) throw new Error(f + ': ' + ts.flattenDiagnosticMessageText(e[0].messageText, ' ')) }
// Sicherheitsnetz: Das Armband versteht nur Latin-1
if (/[^\x00-\x7f]/.test(app + boot)) throw new Error('Firmware enthält Sonderzeichen')
const kb = n => (n / 1024).toFixed(1).replace('.', ',') + ' KB'; const total = Object.values(all).reduce((n, b) => n + Buffer.from(b, 'base64').length, 0)
console.log(`Firmware ${ver}: Programm ${kb(app.length)}, gesamt ${kb(total)}`)
