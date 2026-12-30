/* Hardware des F07. Läuft mit der fertigen Espruino-Fassung 2v05.107 „minimal“, die ohne Eingriff in den Bootloader auskommt.
   Pinbelegung und Startfolge des Displays: github.com/fanoush/ds-d6, espruino/DFU/F07/README.md und das dort verlinkte Beispiel.
   Register des Bewegungssensors: BMA222E (Kennung 0xF8) und BMA253 (0xFA), höchste 8 Bit sind bei beiden gleich angeordnet.
   Mit „prüfen“ markierte Werte lassen sich erst am gelieferten Gerät bestätigen. */
var S = require('Storage'), ST = 'rb.'
var PIN = { SCK: D3, MOSI: D2, DC: D6, RST: D7, CS: D8, BL: D11, BAT: D5, CHG: D13, VIB: D25, KEY: D26, ACS: D18, AEN: D31, ASCK: D19, AMOSI: D20, AMISO: D22, FCS: D23, HLED: D27, HIN: D28 }

/* ---------- Wachhund: startet neu, wenn das Programm hängt oder die Taste über 15 Sekunden gehalten wird ---------- */
E.enableWatchdog(15, false)
setInterval(function () { if (!PIN.KEY.read()) E.kickWatchdog() }, 2000)

/* ---------- Display ST7735, 80 × 160 ---------- */
var g = Graphics.createArrayBuffer(80, 160, 4, { msb: true })
var RGB = [0x000000, 0x4c4c48, 0xa2a29b, 0xf2f1ea, 0x24241f, 0x54544f, 0x8d8d85, 0x31352a, 0x757c66, 0xb4bd9c, 0x3a2f22, 0x8a6f4f, 0xd0a878, 0x20211e, 0x30322d, 0xc4705c]
// 16 Bit je Punkt, höchstes Byte zuerst: deshalb Bytes vertauscht ablegen
function pal(l) { var b = []; l.forEach(function (v) { b.push(v & 255, v >> 8) }); return new Uint16Array(E.toArrayBuffer(E.toString(b))) } // E.toString legt am Stück ab
var PAL = pal(RGB.map(function (c) { var v = c >> 8 & 0xf800 | c >> 5 & 0x7e0 | c >> 3 & 31; return v >> 8 | (v & 255) << 8 })); RGB = null
// Feste Puffer: Der Speicher zerstückelt sich im Betrieb, später fände sich kein zusammenhängender Platz mehr
var strip = Graphics.createArrayBuffer(80, 4, 16, { msb: true }), rows = new Uint8Array(E.toArrayBuffer(E.toString(new Uint8Array(160)))), IMG = { width: 80, height: 4, bpp: 4, palette: PAL, buffer: rows.buffer }, lit = false
function lcmd(c, d) { PIN.DC.write(0); SPI1.write(c, PIN.CS); if (d) { PIN.DC.write(1); SPI1.write(d, PIN.CS) } }
function backlight(v) { v = 1 - v; if (v <= 0) PIN.BL.write(0); else if (v >= 1) PIN.BL.write(1); else analogWrite(PIN.BL, v, { freq: 200 }) } // leuchtet bei 0
function lcdInit() {
  PIN.CS.write(1); PIN.DC.write(1); PIN.RST.write(1); SPI1.setup({ sck: PIN.SCK, mosi: PIN.MOSI, baud: 8000000, mode: 0 }); digitalPulse(PIN.RST, 0, 10); digitalPulse(PIN.RST, 1, 0)
  lcmd(0x11); digitalPulse(PIN.DC, 1, 10); digitalPulse(PIN.DC, 1, 0)
  lcmd(0xb1, [1, 8, 5]); lcmd(0xb2, [1, 8, 5]); lcmd(0xb3, [1, 8, 5, 5, 8, 5]); lcmd(0xb4, [0]); lcmd(0xc0, [0x28, 8, 4]); lcmd(0xc1, [0xc0]); lcmd(0xc2, [0xd, 0]); lcmd(0xc3, [0x8d, 0x2a]); lcmd(0xc4, [0x8d, 0xee]); lcmd(0xc5, [0x1d])
  lcmd(0x36, [0xc8]); lcmd(0x3a, [5]) // prüfen: Drehung und Farbreihenfolge
}
function flip() {
  if (!lit) return; var y, b = 160
  lcmd(0x2a, [0, 24, 0, 103]); lcmd(0x2b, [0, 0, 0, 159]); lcmd(0x2c); PIN.DC.write(1)
  for (y = 0; y < 160; y += 4) { rows.set(new Uint8Array(g.buffer, y * 40, b)); strip.drawImage(IMG, 0, 0); SPI1.write(strip.buffer, PIN.CS) }
}

/* ---------- Bewegungssensor, teilt sich die Leitungen mit dem Speicherbaustein ---------- */
var A = new SPI(), aid = 0
function ar(r) { return A.send([0x80 | r, 0], PIN.ACS)[1] }
function aw(r, v) { A.send([r, v], PIN.ACS) }
function accInit() {
  PIN.FCS.write(1); PIN.ACS.write(1); PIN.AEN.write(1); A.setup({ sck: PIN.ASCK, miso: PIN.AMISO, mosi: PIN.AMOSI, mode: 0 }); aid = ar(0)
  if (aid !== 0xf8 && aid !== 0xfa) { aid = 0; return }
  aw(0x0f, 5); aw(0x10, 8); aw(0x3e, 0x80) // ±4 g, 15,6 Werte je Sekunde, laufender Zwischenspeicher
}
function acc() {
  if (!aid) return []; var n = ar(0x0e) & 127, o = [], d, i; if (n > 32) n = 32
  for (i = 0; i < n; i++) { d = new Int8Array(new Uint8Array(A.send([0xbf, 0, 0, 0, 0, 0, 0], PIN.ACS)).buffer); o.push([d[2], d[4], d[6]]) }
  return o
}

/* ---------- Puls: Lichtsensor direkt am Analogeingang ---------- */
var hrT = 0
function hr(b, f) { if (hrT) clearInterval(hrT); hrT = 0; PIN.HLED.write(b ? 1 : 0); if (b) hrT = setInterval(function () { f(analogRead(PIN.HIN)) }, 40) } // prüfen: Eingang und Pegel der LED

/* ---------- Vibration ---------- */
var vibT = 0
function vib(p, s) { if (vibT) clearTimeout(vibT); vibT = 0; var i = 0; (function f() { vibT = 0; if (i >= p.length || i > 20) return PIN.VIB.write(0); if (i & 1) PIN.VIB.write(0); else if (s >= 1) PIN.VIB.write(1); else analogWrite(PIN.VIB, s, { freq: 100 }); vibT = setTimeout(f, p[i++]) })() }

/* ---------- Speicher ---------- */
/* Kleine Dateien liegen im Dateispeicher von Espruino. Alles, was oft neu geschrieben wird, liegt in festen Seiten zu 4 KB:
   0-7 Tageswerte, 8-11 Trainingspläne, 12 Puls im Training, 13-19 und 20-26 zwei Plätze für dieses Programm.
   Der Bereich 0x4b000 bis 0x65fff ist die zweite Bank des Bootloaders. Sie wird nur beim Aufspielen über DFU gebraucht (Speicherplan: fanoush/ds-d6, F07/README).
   Das gilt nur für die kleine Fassung von Espruino. Bei der großen läge hier Espruino selbst, deshalb die Sperre über E.sum, das der kleinen fehlt. */
var F = require('Flash'), R0 = 0x4b000
// Espruino verlangt ganze Zahlen als Adresse, deshalb | 0
/** Schreibt d an Stelle a. Ohne d wird die Seite an Stelle a gelöscht. Alles außerhalb des freien Bereichs ist gesperrt. */
function fw(d, a) { if (E.sum || a < 0 || a + (d ? d.length : 4096) > 0x1b000) throw new Error('Speicher gesperrt'); a = R0 + a | 0; if (d) F.write(d, a); else F.erasePage(a) }
function fr(l, a) { return E.memoryArea(R0 + a | 0, l) } // zeigt direkt auf den Speicher und belegt keinen Arbeitsspeicher
function day3(a) { var s = fr(4, a + 3456); return s.charCodeAt(0) | s.charCodeAt(1) << 8 | s.charCodeAt(2) << 16 }
function rd(n) { return S.read(ST + n) }
var tOk = false
var H = {
  g: g, hw: 'F07', demo: false, fast: !!E.convolve, logo: null,
  now: function () { return Date.now() }, rnd: Math.random,
  // Die kleine Fassung kennt E.convolve nicht. Dann genügt jeder zweite Wert.
  conv: E.convolve || function (a, b, o) { var s = 0, i; for (i = 0; i < a.length; i += 2) s += a[i] * b[i + o]; return s * 2 },
  timeOk: function () { return tOk }, setTime: function (s) { setTime(s); tOk = true },
  flip: flip, pal: pal,
  lcd: function (b, n) { if (b && !lit) { lcdInit(); lit = true; flip(); lcmd(0x13); lcmd(0x29) } if (b) backlight([0, 0.06, 0.15, 0.35, 0.65, 1][n]); else if (lit) { lcmd(0x28); lcmd(0x10); backlight(0); lit = false; [PIN.DC, PIN.SCK, PIN.MOSI, PIN.RST, PIN.CS].forEach(function (p) { p.mode('analog') }) } },
  file: function (n, o, l) { return S.read(ST + 'f' + n, o, l) },
  load: rd, save: function (n, v) { if (v === null) S.erase(ST + n); else S.write(ST + n, v) },
  // Trainingsplan: ein Satz je 64 Byte. Zwei Plätze, damit eine Änderung den laufenden Plan nicht stört.
  planNew: function (f) { fw(null, (8 + f * 2) * 4096); fw(null, (9 + f * 2) * 4096) }, planSet: function (f, i, s) { if (i > 127) return; while (s.length < 64) s += '\0'; fw(s.substr(0, 64), (8 + f * 2) * 4096 + i * 64) }, plan: function (f, i) { if (i > 127) return null; var s = fr(64, (8 + f * 2) * 4096 + i * 64), e; if (s[0] === '\xff') return null; e = s.indexOf('\0'); return e < 0 ? s : s.substr(0, e) },
  // Ein Tag: 288 Einträge zu 4 Byte (Schritte 10 Bit, Schlagschwankung 6 Bit in Schritten von 3 ms, Bewegung, Puls), drei Tage je Seite, acht Seiten im Kreis. Am Ende der Seite steht, welche drei Tage es sind.
  rec: function (k, i, r) { var t = Math.floor(k / 3), a = t % 8 * 4096; if (day3(a) !== t) { fw(null, t % 8 * 4096); fw(E.toString([t & 255, t >> 8, 0, 0]), a + 3456) } fw(E.toString([r[0] & 255, r[0] >> 8 | RBR((r[3] || 0) / 3) << 2, r[1], r[2]]), a + k % 3 * 1152 + i * 4) },
  get: function (k, i) { var t = Math.floor(k / 3), a = t % 8 * 4096, s; if (day3(a) !== t) return null; s = fr(4, a + k % 3 * 1152 + i * 4); if (s === '\xff\xff\xff\xff') return null; k = s.charCodeAt(1); return [s.charCodeAt(0) | (k & 3) << 8, s.charCodeAt(2), s.charCodeAt(3), (k >> 2) * 3] },
  // Puls des laufenden Trainings, immer vier Werte auf einmal
  hrNew: function () { fw(null, 12 * 4096) }, hrAdd: function (o, s) { fw(s, 12 * 4096 + o) }, hrGet: function () { var s = fr(480, 12 * 4096), e = s.indexOf('\xff'); return e < 0 ? s : s.substr(0, e) },
  batt: function () { var v = 4.2 / 0.18 * analogRead(PIN.BAT); return { p: Math.max(0, Math.min(100, Math.round((v - 3.5) / 0.0069))), c: !!PIN.CHG.read() } }, // prüfen: Kennlinie
  acc: acc, hr: hr, vib: vib,
  send: function (s) { Bluetooth.write(s) },
  /** Neue Fassung dieses Programms in den freien der beiden Plätze. Erst wenn die Prüfsumme stimmt, wird umgeschaltet. */
  update: function (o) { var i, s, n = 1 - +(rd('a') || '0,')[0], p = 13 + n * 7; if (o.z > 28672) return 0; if (o.o === 0) for (i = 0; i < 7; i++) { E.kickWatchdog(); fw(null, (p + i) * 4096) } fw(atob(o.b), p * 4096 + o.o); if (!o.c) return 1; E.kickWatchdog(); if (RBC(E.memoryArea(R0 + p * 4096 | 0, o.z)) !== o.c) return 0; S.write(ST + 'a', n + ',' + o.z); S.erase(ST + 'n'); return 2 },
  reboot: function () { E.reboot() },
  /** Werkstatt: Konsole freigeben, bis das Armband neu startet */
  bench: function () { Bluetooth.setConsole(true); NRF.setAdvertising({}, { name: 'ROEK Werkstatt' }) }
}

/* ---------- Start ---------- */
var L = S.read(ST + 'logo'); H.logo = { width: L.charCodeAt(0), height: L.charCodeAt(1), buffer: E.toArrayBuffer(L.substr(2)) }
accInit()
var app = RB(H)
PIN.KEY.mode('input_pulldown')
setWatch(function (e) { app.key(e.state) }, PIN.KEY, { repeat: true, edge: 'both', debounce: 25 })
if (E.setConsole) E.setConsole(null, { force: true }); else LoopbackA.setConsole(true)
Bluetooth.on('data', function (d) { app.rx(d) })
NRF.on('connect', function () { app.link(true) }); NRF.on('disconnect', function () { app.link(false) })
NRF.setAdvertising({}, { name: 'ROEK Band' })
app.start(false)
