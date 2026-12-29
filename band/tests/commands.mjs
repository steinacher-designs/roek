// Prüft, ob jeder Befehl, den die Firmware benutzt, in der fertigen Espruino-Datei für das F07 wirklich vorkommt.
// Aufruf: node band/tests/commands.mjs <…_app.bin> [weitere]
import { readFileSync } from 'node:fs'
import ts from 'typescript'
const root = new URL('..', import.meta.url).pathname; let bad = 0
const files = ['firmware/build/app.js', 'firmware/build/boot.js']; const used = new Map(); const own = new Set(['length'])
for (const f of files) {
  const s = ts.createSourceFile(f, readFileSync(root + f, 'latin1'), ts.ScriptTarget.ES5, true, ts.ScriptKind.JS); const add = (n, w) => used.set(n, (used.get(n) ?? new Set()).add(w)); const decl = new Set()
  const walk = n => {
    if (ts.isPropertyAssignment(n)) own.add(n.name.text); if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isPropertyAccessExpression(n.left)) own.add(n.left.name.text)
    if ((ts.isVariableDeclaration(n) || ts.isParameter(n) || ts.isFunctionDeclaration(n) || ts.isFunctionExpression(n)) && n.name) decl.add(n.name.text); if (ts.isCatchClause(n) && n.variableDeclaration) decl.add(n.variableDeclaration.name.text)
    if (ts.isPropertyAccessExpression(n)) add(n.name.text, n.expression.getText().slice(0, 14)); else if (ts.isIdentifier(n) && !(ts.isPropertyAccessExpression(n.parent) && n.parent.name === n) && !(ts.isPropertyAssignment(n.parent) && n.parent.name === n)) add('#' + n.text, 'global'); ts.forEachChild(n, walk)
  }
  walk(s); for (const d of decl) used.delete('#' + d)
}
// Eigene Felder, die über JSON-Nachrichten oder this entstehen, stehen nicht als Zuweisung im Quelltext
const DATA = new Set(['t', 'c', 'k', 'i', 'o', 'b', 'e', 'd', 'n', 's', 'w', 'x', 'z', 'v', 'h', 'f', 'q', 'id', 'at', 'free', 'state', 'undefined'])
// Vorhanden nur in der großen Fassung, im Quelltext mit Ersatz
const OPTIONAL = new Set(['convolve', 'sum'])
for (const bin of process.argv.slice(2)) {
  const raw = readFileSync(bin, 'latin1'); const has = w => new RegExp('(^|[^A-Za-z0-9_])' + w + '\\0').test(raw) || /^(D\d+|SPI1|SPI|true|false|null)$/.test(w)
  const miss = [...used].filter(([n, from]) => { const w = n.replace('#', ''); return !DATA.has(w) && !(own.has(w) && !n.startsWith('#') && ![...from].some(x => /^(E|NRF|Math|JSON|Graphics|Bluetooth|SPI1|LoopbackA)$/.test(x))) && !has(w) }); const hard = miss.filter(([n]) => !OPTIONAL.has(n))
  console.log(bin.split('/').pop(), `${used.size} Namen geprüft`, hard.length ? 'FEHLT: ' + hard.map(([n, w]) => `${n} (${[...w].join(', ')})`).join('; ') : 'alle vorhanden', miss.length > hard.length ? `mit Ersatz: ${miss.filter(([n]) => OPTIONAL.has(n)).map(x => x[0])}` : ''); if (hard.length) bad = 1
}
process.exit(bad)
