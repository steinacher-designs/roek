import { createBand, VERSION } from './device.js'
import { BandClient } from '../link/client.js'
import { PRODUCT_URL } from './product.js'
const $ = id => document.getElementById(id); const FACE = ['Ruhe', 'Linie', 'Heute', 'Groß']; const SETS = [['Bankdrücken', 'W', '1/1', '40 kg', '8 Wdh.', 60], ['Bankdrücken', 'A', '1/3', '82,5 kg', '8-10 Wdh.', 90], ['Bankdrücken', 'A', '2/3', '82,5 kg', '8-10 Wdh.', 90], ['Bankdrücken', 'A', '3/3', '80 kg', '8-10 Wdh.', 120], ['Rumänisches Kreuzheben', 'A', '1/2', '100 kg', '6 Wdh.', 120], ['Rumänisches Kreuzheben', 'A', '2/2', '100 kg', '6 Wdh.', 90], ['Plank', 'A', '1/1', '', '45 s', 0]].map(([name, kind, of, weight, reps, rest]) => ({ name, kind, of, weight, reps, rest }))
const KEY = 'roek-band-sim'; const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {} } catch { return {} } }; const keep = p => { try { localStorage.setItem(KEY, JSON.stringify({ ...load(), ...p })) } catch { /* ohne Speicher geht es auch */ } }
let band, client, live = false, cfg = {}, run = null, buzzT, sp = 1
$('ver').textContent = VERSION; $('product').src = PRODUCT_URL
const chips = (id, opts, value, set) => { const b = $(id); b.replaceChildren(...opts.map(([v, l]) => { const x = document.createElement('button'); x.type = 'button'; x.textContent = l; x.setAttribute('aria-pressed', String(v === value)); x.onclick = () => set(v); return x })) }
const note = t => { $('note').textContent = t }
function boot(quick) {
  band?.stop(); live = false; run = null; const box = $('band')
  band = createBand({ canvas: $('lcd'), store: load().band, onSave: s => keep({ band: s }), quick, timeKnown: !!load().key, onText: t => setTimeout(() => client.rx(t), 15), onReboot: () => boot(false), onScreen: (on, l) => { $('lcd').style.opacity = on ? l : 0 },
    onVibrate: p => { clearTimeout(buzzT); let i = 0; const f = () => { if (i >= p.length || i > 20) { delete box.dataset.buzz; return } if (i % 2) delete box.dataset.buzz; else box.dataset.buzz = ''; buzzT = setTimeout(f, p[i++]) }; f(); navigator.vibrate?.(p) } })
  band.speed(sp); client = new BandClient({ key: load().key, write: t => new Promise(r => setTimeout(() => { band.rx(t); r() }, 4)), on: heard }); draw()
}
function heard(t, v) {
  if (t === 'pair') { $('pair').hidden = false; $('code').value = ''; $('code').focus({ preventScroll: true }); note('Das Armband zeigt einen vierstelligen Code.') }
  if (t === 'locked') { live = false; note('Das Armband ist schon mit einem anderen Handy gekoppelt. Trenne es dort im Menü.') }
  if (t === 'status') { cfg = v.c2 } if (t === 'config') cfg = v
  if (t === 'ready') { live = true; $('pair').hidden = true; note(''); if (run) void sendRun() ; else void client.workouts(); const t = new Date(band.now()); void client.today(Math.floor((t - t.getTimezoneOffset() * 6e4) / 864e5), 78, 8.4) }
  if (t === 'set' && run && v.w === run.id) { const now = band.now(); done(v.i, now, true) }
  if (t === 'workout') note(`Vom Armband übertragen: ${v.hr.length ? v.hr.length + ' Pulswerte (Demodaten)' : 'Training ohne Puls'}.`)
  draw()
}
async function sendRun() { await client.setPlan(run.id, run.start, SETS); await client.position(run.i, run.rest); draw() }
function done(i, at, fromBand) { if (!run || i !== run.i) return; run.i++; const r = SETS[i].rest; run.rest = r && run.i < SETS.length ? { endsAt: at + r * 1000, total: r } : null; if (!fromBand || true) void client.position(run.i, run.rest); draw() }
function draw() {
  $('link').textContent = live ? 'Verbunden' : 'Nicht verbunden'; $('connect').textContent = live ? 'Trennen' : 'Verbinden'
  chips('faces', FACE.map((n, i) => [i, n]), cfg.face ?? 0, face => live ? client.config({ face }) : note('Verbinde zuerst das Armband.')); chips('stealth', [[0, 'Aus'], [1, 'An']], cfg.st ?? 0, st => live ? client.config({ st }) : note('Verbinde zuerst das Armband.')); chips('vib', [[0, 'Aus'], [1, 'Zart'], [2, 'Normal'], [3, 'Stark']], cfg.vib ?? 2, vib => live ? client.config({ vib }) : note('Verbinde zuerst das Armband.'))
  chips('mode', [['still', 'Ruhig'], ['walk', 'Gehen'], ['lift', 'Satz']], band.demo.mode, m => { band.demo.mode = m; draw() }); chips('speed', [[1, 'Normal'], [10, '10-fach'], [60, '60-fach']], sp, s => { sp = s; band.speed(s); draw() }); $('pv').textContent = band.demo.pulse; $('bv').textContent = band.demo.battery + ' %'
  $('sets').replaceChildren(...(run ? SETS : []).map((s, i) => { const d = document.createElement('div'); d.className = 'set'; if (i < run.i) d.dataset.done = ''; if (i === run.i) d.dataset.now = ''; const l = document.createElement('div'); const b = document.createElement('b'); b.textContent = s.name; const p = document.createElement('p'); p.className = 'sub'; p.textContent = `${s.kind === 'W' ? 'Aufwärmen' : 'Satz'} ${s.of}${s.weight ? ', ' + s.weight : ''}, ${s.reps}`; l.append(b, p); d.append(l); if (i === run.i) { const x = document.createElement('button'); x.className = 'b'; x.textContent = 'Fertig'; x.onclick = () => done(i, band.now()); d.append(x) } return d }))
  $('go').textContent = run ? 'Training beenden' : 'Training starten'; tick()
}
function tick() { const r = run?.rest; const l = r ? Math.ceil((r.endsAt - band.now()) / 1000) : 0; if (r && l <= 0) run.rest = null; $('restbox').hidden = l <= 0; $('left').textContent = `${Math.floor(l / 60)}:${String(l % 60).padStart(2, '0')}` }
setInterval(tick, 250)
$('connect').onclick = () => { if (live) { live = false; band.disconnect(); note('Getrennt. Das Armband arbeitet allein weiter.'); return draw() } note(''); band.disconnect(); band.connect(); void client.hello() }
$('pair').onsubmit = async e => { e.preventDefault(); try { keep({ key: await client.pair($('code').value.trim()) }) } catch (x) { $('pair').hidden = true; note(x.message) } }
$('go').onclick = async () => { if (run) { await client.end(); run = null } else { run = { id: 'p' + Date.now().toString(36), start: band.now(), i: 0, rest: null }; if (live) await sendRun(); else note('Ohne Verbindung startet nur das Handy. Verbinde das Armband, dann übernimmt es das Training.') } draw() }
$('pulse').oninput = e => { band.demo.pulse = +e.target.value; $('pv').textContent = e.target.value }; $('bat').oninput = e => { band.demo.battery = +e.target.value; $('bv').textContent = e.target.value + ' %' }
for (const [a, b, c] of [['big', 'real', false], ['real', 'big', true]]) $(a).onclick = () => { $('band').classList.toggle('real', c); $(a).setAttribute('aria-pressed', 'true'); $(b).setAttribute('aria-pressed', 'false') }
$('restart').onclick = () => boot(false)
for (const k of [$('key'), $('mini')]) {
  const down = e => { e.preventDefault(); if ('down' in k.dataset) return; k.dataset.down = ''; if (e.pointerId != null) k.setPointerCapture(e.pointerId); band.press() }; const up = () => { if (!('down' in k.dataset)) return; delete k.dataset.down; band.release() }
  k.addEventListener('pointerdown', down); k.addEventListener('pointerup', up); k.addEventListener('pointercancel', up); k.addEventListener('contextmenu', e => e.preventDefault()); k.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) down(e) }); k.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') up() })
}
// Ist das große Armband aus dem Bild gescrollt, bleibt ein kleines in der Ecke
new IntersectionObserver(([x]) => { $('mini').hidden = x.isIntersecting }, { threshold: 0.35 }).observe($('band'))
const mirror = () => { if (!$('mini').hidden) { $('lcd2').getContext('2d').drawImage($('lcd'), 0, 0); $('lcd2').style.opacity = $('lcd').style.opacity } requestAnimationFrame(mirror) }; mirror()
globalThis.roekBand = () => band // für die automatischen Prüfungen
boot(false)
