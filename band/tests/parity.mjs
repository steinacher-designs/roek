// Vergleicht jedes Bild des Simulators mit dem echten Espruino. Aufruf: node band/tests/parity.mjs <espruino> [weitere]
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { minify } from 'terser'
import { OPTIONS } from '../tools/options.mjs'
import { createGraphics, E } from '../simulator/graphics.js'
const root = new URL('..', import.meta.url).pathname; const rd = p => readFileSync(root + p, 'utf8'); const as = JSON.parse(rd('firmware/core/assets.json'))
const core = ['analyse', 'sense', 'core'].map(f => rd(`firmware/core/${f}.js`)).join('\n'); const sc = rd('tests/scenario.js'); const wrap = `function(H,setTimeout,setInterval,clearTimeout,clearInterval){${core};return RB(H)}`
// Im echten Espruino läuft wie am Armband die gebaute Fassung
const built = (await minify(core, { ...OPTIONS, toplevel: false, mangle: { toplevel: false } })).code; const wrapB = wrap.replace(core, () => built)
const conv = '(function(a,b,o){var s=0,i;for(i=0;i<a.length;i++)s+=a[i]*b[i+o];return s})'
const G = createGraphics(80, 160); const shots = {}; const FILES = Object.fromEntries(['x', 'l', 'k', 'm', 's'].map(k => [k, Buffer.from(as[k], 'base64').toString('latin1')]))
const LOGO = { width: as.logo.w, height: as.logo.h, buffer: new Uint8Array(Buffer.from(as.logo.b, 'base64')) }
const res = new Function('G', 'FILES', 'LOGO', 'SNAP', 'E', 'CONV', 'PALF', `${sc};return scenario(${wrap})`)(G, FILES, LOGO, n => { shots[n] = Uint8Array.from(G.px) }, E, new Function('return ' + conv)(), a => a)
const hash = p => { let h = 7; for (let i = 0; i < p.length; i += 2) h = (h * 31 + (p[i] << 4 | p[i + 1])) % 8388593; return h }
mkdirSync('/tmp/band', { recursive: true }); writeFileSync('/tmp/band/shots.json', JSON.stringify(Object.fromEntries(Object.entries(shots).map(([k, v]) => [k, Buffer.from(v).toString('base64')]))))
const { app, sent, ...rest } = res; console.log('Simulator:', Object.keys(shots).length, 'Bilder', JSON.stringify(rest)); let bad = 0
for (const bin of process.argv.slice(2)) {
  const js = `var G=Graphics.createArrayBuffer(80,160,4,{msb:true}),LOGO={width:${as.logo.w},height:${as.logo.h},buffer:E.toArrayBuffer(atob("${as.logo.b}"))},FILES={${['x', 'l', 'k', 'm', 's'].map(k => `${k}:atob("${as[k]}")`)}},CONV=${conv},PALF=function(l){var b=[];l.forEach(function(v){b.push(v&255,v>>8)});return new Uint16Array(E.toArrayBuffer(E.toString(b)))};\nfunction SNAP(n){var b=new Uint8Array(G.buffer),h=7,i;for(i=0;i<b.length;i++)h=(h*31+b[i])%8388593;process.memory();print("#"+n+" "+h)}\n${sc}\nvar r=scenario(${wrapB});print("#ende "+JSON.stringify({stealthDark:r.stealthDark,vibs:r.vibs,steps:r.steps,hr:r.hr,night:r.night}));quit()`
  writeFileSync('/tmp/band/run.js', Buffer.from(js.replace(/[^\x00-\x7f]/g, c => '?'), 'latin1')); let o; try { o = execFileSync(bin, ['/tmp/band/run.js'], { encoding: 'latin1', maxBuffer: 1e8, timeout: 540000 }) } catch (e) { o = e.stdout }
  const got = Object.fromEntries([...o.matchAll(/^#(\S+) (.*)$/gm)].map(m => [m[1], m[2]])); const miss = Object.keys(shots).filter(k => got[k] !== String(hash(shots[k]))); bad += miss.length; if (got.ende !== JSON.stringify(rest)) { bad++; console.log('  Werte weichen ab', got.ende) }
  console.log(bin.split('/').pop(), miss.length ? 'ABWEICHUNG: ' + miss.join(', ') : `alle ${Object.keys(shots).length} Bilder gleich`); if (/Uncaught|ERROR|MEMORY/.test(o)) { bad++; console.log(o.match(/.*(Uncaught|ERROR|MEMORY)[^]{0,300}/g).slice(0, 2)) }
}
process.exit(bad ? 1 : 0)
