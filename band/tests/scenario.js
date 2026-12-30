/* Ablauf für den Bildvergleich. Läuft unverändert in Node (Simulator) und im echten Espruino.
   Vorher gesetzt: FILES (Schriften als Text), LOGO, G (Zeichenfläche), SNAP(name) */
var T0 = 1798545600000, now = T0, tm = [], tid = 1, store = {}, days = {}, plans = [[], []], out = [], vibs = 0, lcdOn = false, sent = []
function setTimeoutV(f, ms) { tm.push({ i: tid, t: now + Math.max(1, ms), f: f }); return tid++ }
function setIntervalV(f, ms) { tm.push({ i: tid, t: now + ms, f: f, e: ms }); return tid++ }
function clearV(i) { tm = tm.filter(function (x) { return x.i !== i }) }
function run(ms) { var end = now + ms, b, i; while (true) { b = null; for (i = 0; i < tm.length; i++) if (!b || tm[i].t < b.t) b = tm[i]; if (!b || b.t > end) break; now = b.t; if (b.e) b.t += b.e; else clearV(b.i); b.f() } now = end }
var pulseT = 0, hrF = null, walk = false
var H = {
  g: G, pal: PALF, hw: 'TEST', demo: true, fast: true, logo: LOGO, now: function () { return now }, rnd: function () { return 0.2581 }, conv: CONV,
  timeOk: function () { return tset }, setTime: function (s) { tset = true }, flip: function () { }, lcd: function (b) { lcdOn = b },
  file: function (n, o, l) { return FILES[n].substr(o, l) }, load: function (n) { return store[n] }, save: function (n, v) { if (v === null) delete store[n]; else store[n] = v },
  planNew: function (f) { plans[f] = [] }, planSet: function (f, i, s) { plans[f][i] = s }, plan: function (f, i) { return plans[f][i] },
  rec: function (k, i, r) { days[k + '/' + i] = r }, get: function (k, i) { return days[k + '/' + i] || null }, hrNew: function () { store.hr = '' }, hrAdd: function (o, s) { store.hr = store.hr.substr(0, o) + s }, hrGet: function () { return store.hr || '' },
  batt: function () { return { p: 64, c: false } },
  acc: function () { var o = [], i, a; for (i = 0; i < 16; i++) { a = walk ? Math.sin((now / 1000 + i / 15.6) * Math.PI * 3.6) * 9 : 0; o.push([0, Math.round(a * 0.4), 32 + Math.round(a)]) } return o },
  hr: function (b, f) { if (pulseT) clearV(pulseT); pulseT = 0; if (b) pulseT = setIntervalV(function () { var p = now / 1000 * 72 / 60 * Math.PI * 2; f(0.5 + 0.004 * Math.sin(p) + 0.0015 * Math.sin(2 * p + 1)) }, 40) },
  vib: function () { vibs++ }, send: function (s) { sent.push(s) }, update: function () { return 1 }, reboot: function () { }, bench: function () { }
}, tset = false
function scenario(RB) {
  var a = RB(H, setTimeoutV, setIntervalV, clearV, clearV), i, d
  function say(o) { a.rx(JSON.stringify(o) + '\n') }
  function tap() { a.key(true); run(80); a.key(false); run(20) }
  function hold() { a.key(true); run(700); a.key(false); run(20) }
  a.start(false); run(250); SNAP('start-1'); run(280); SNAP('start-2'); run(200); SNAP('start-3'); run(1500); SNAP('ohne-zeit')
  a.link(true); say({ t: 'hi' }); run(50); SNAP('koppeln'); say({ t: 'pair', c: '3322', k: 'abcdef0123456789' }); run(50); SNAP('gekoppelt'); say({ t: 'time', s: T0 / 1000, z: 60 }); run(9000); say({ t: 'cfg', c: { to: 900, hr: 0 } })
  d = Math.floor((T0 / 1000 + 3600) / 86400); for (i = 0; i < 90; i++) days[d + '/' + i] = i < 84 ? [0, i % 11 ? 1 : 6, i % 2 ? 0 : 52 + i % 5] : [90, 40, 0]
  tap(); for (i = 0; i < 4; i++) { SNAP('blatt-' + i); say({ t: 'cfg', c: { face: (i + 1) % 4 } }); run(20) }
  say({ t: 'cfg', c: { goal: 8000 } }); walk = true; run(330000); walk = false; tap(); run(30); SNAP('heute-leer'); say({ t: 'day', k: d, r: 78, s: 8.4 }); run(20); SNAP('heute'); say({ t: 'cfg', c: { face: 2 } }); for (i = 0; i < 7; i++) tap(); SNAP('blatt-heute'); say({ t: 'cfg', c: { face: 0 } }); tap(); tap(); SNAP('schritte'); tap(); SNAP('puls'); hold(); run(100); SNAP('puls-misst'); run(16000); SNAP('puls-wert'); run(40000)
  tap(); SNAP('schlaf'); tap(); SNAP('training-frei'); tap(); SNAP('pause'); tap(); SNAP('einstellungen'); hold(); for (i = 0; i < 9; i++) { SNAP('menue-' + i); tap() }
  for (i = 0; i < 8; i++) tap(); hold(); run(500)
  say({ t: 'wo', id: 'p1', b: Math.floor(now / 1000), n: 5 }); ['Bankdr\xFCcken|W|1/1|40 kg|8 Wdh.|60', 'Bankdr\xFCcken|A|1/2|82,5 kg|8-10 Wdh.|90', 'Bankdr\xFCcken|A|2/2|82,5 kg|8-10 Wdh.|90', 'Rum\xE4nisches Kreuzheben|A|1/1|100 kg|6 Wdh.|120', 'Plank|A|1/1||45 s|0'].forEach(function (x, i) { say({ t: 'ws', i: i, x: x }) })
  run(200); SNAP('satz-aufwaermen'); run(21000); hold(); run(500); SNAP('pause-laeuft'); run(52000); SNAP('pause-ende'); run(9000); SNAP('satz-arbeit')
  say({ t: 'pos', w: 'p1', i: 3 }); run(50); SNAP('satz-lang'); say({ t: 'pos', w: 'p1', i: 4 }); run(50); SNAP('satz-zeit'); say({ t: 'pos', w: 'p1', i: 5 }); run(50); SNAP('alle-saetze'); say({ t: 'end', w: 'p1' }); run(100); SNAP('fertig')
  run(20000); say({ t: 'cfg', c: { st: 1 } }); run(200); var off = !lcdOn; tap(); off = off && !lcdOn; hold(); SNAP('stealth-uhr')
  return { app: a, stealthDark: off, vibs: vibs, sent: sent, steps: a.dbg().steps, hr: a.dbg().hr.hr, night: a.dbg().night }
}
