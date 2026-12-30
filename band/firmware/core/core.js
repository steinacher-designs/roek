/* RØK Band, Kern: Anzeige, Bedienung, Training, Speicher und Verbindung.
   Derselbe Quellcode läuft auf dem Armband (Espruino 2v10) und im Simulator. Alles, was Hardware betrifft, kommt über H.
   Schreibweise bewusst schlicht: kein for..of, keine Zerlegung, keine Vorgabewerte, nur Zeichen aus Latin-1. */
function RB(H) {
  var g = H.g, VER = '0.2.0', DAY = 86400
  var cfg = { face: 0, bri: 3, to: 7, st: 0, vib: 2, hr: 10, sl: 1, wr: 0, v: null, al: null, ad: 127, goal: 0, rv: 1, key: null, aw: 0, hv: 0 }
  var tz = 0, on = false, page = 0, offT = 0, tickT = 0, msg = '', menu = -1, sub = null
  var W = null, rest = null, restT = [], pair = null, linked = false, authed = false
  var stepsDay = 0, dayK = 0, m5 = null, last = { hr: 0, at: 0 }, pulse = null, night = null, hrOn = 0, view = null, wasDown = 0, alarmAt = 0, battP = null, td = null, beat = null, rung = -1, mov = 0

  /* ---------- Zeit ohne Zeitzonen-Bibliothek ---------- */
  function ls() { return Math.floor(H.now() / 1000) + tz * 60 }
  function p2(n) { return (n < 10 ? '0' : '') + n }
  function ymd(k) { // Tage seit 1970 in Jahr, Monat, Tag
    var z = k + 719468, e = Math.floor(z / 146097), d = z - e * 146097, y = Math.floor((d - Math.floor(d / 1460) + Math.floor(d / 36524) - Math.floor(d / 146096)) / 365), q = d - (365 * y + Math.floor(y / 4) - Math.floor(y / 100)), m = Math.floor((5 * q + 2) / 153), mo = m < 10 ? m + 3 : m - 9
    return [y + e * 400 + (mo <= 2 ? 1 : 0), mo, q - Math.floor((153 * m + 2) / 5) + 1]
  }
  var WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']
  function date() { var k = Math.floor(ls() / DAY), d = ymd(k); return WD[(k + 4) % 7] + ' ' + d[2] + '.' + d[1] + '.' }
  function hm(sec) { sec = Math.max(0, Math.floor(sec)); var h = Math.floor(sec / 3600), m = Math.floor(sec / 60) % 60; return h ? h + ':' + p2(m) + ':' + p2(sec % 60) : m + ':' + p2(sec % 60) }

  /* ---------- Zeichnen ---------- */
  // Farbplätze: 0 Schwarz, je drei Stufen für Weiß, Grau, Salbei, Sand, Rot, danach Linien
  var INK = 1, DIM = 4, SAGE = 7, SAND = 10
  /** Farbtabellen einmal anlegen: Sie müssen auf dem Armband am Stück im Speicher liegen */
  var PAL = {}; function pal(c) { return PAL[c] || (PAL[c] = H.pal([0, c, c + 1, c + 2])) }
  function font(k) { var h = H.file(k, 0, 2), n = h.charCodeAt(1); return { h: h.charCodeAt(0), n: n, c: H.file(k, 2, n), w: H.file(k, 2 + n, n), o: H.file(k, 2 + 2 * n, 2 * n), b: 2 + 4 * n, k: k } }
  var F = {}; function fo(k) { return F[k] || (F[k] = font(k)) }
  function width(s, f) { var i, x = 0, j; for (i = 0; i < s.length; i++) { j = f.c.indexOf(s[i]); x += j < 0 ? Math.ceil(f.h / 4) : f.w.charCodeAt(j) } return x }
  /** a: 0 links, 1 Mitte, 2 rechts. Gibt die Breite zurück. */
  function txt(s, x, y, k, c, a) {
    var f = fo(k), i, j, w, o; s = '' + s; w = width(s, f); if (a) x -= a === 1 ? w >> 1 : w
    for (i = 0; i < s.length; i++) {
      j = f.c.indexOf(s[i]); if (j < 0) { x += Math.ceil(f.h / 4); continue }
      o = f.w.charCodeAt(j); if (x + o > 0 && x < 80) g.drawImage({ width: o, height: f.h, bpp: 2, transparent: 0, palette: pal(c), buffer: E.toArrayBuffer(H.file(k, f.b + f.o.charCodeAt(j * 2) + (f.o.charCodeAt(j * 2 + 1) << 8), Math.ceil(o * f.h / 4))) }, x, y)
      x += o
    }
    return w
  }
  function cut(s, k, max) { var f = fo(k); if (width(s, f) <= max) return s; while (s.length && width(s + '.', f) > max) s = s.substr(0, s.length - 1); return s.trim() + '.' }
  /** Höchstens zwei Zeilen, möglichst an Leerzeichen oder Bindestrich getrennt */
  function wrap(s, k, max) {
    var f = fo(k), i, c = -1, n; if (width(s, f) <= max) return [s]
    for (i = 1; i < s.length && width(s.substr(0, i), f) <= max; i++) if (s[i] === ' ' || s[i - 1] === '-') c = i
    if (c < 1) { c = i - 2; if (c > 5 && s.length - c < 4) c = s.length - 4; n = s.substr(0, c) + '-' } else n = s.substr(0, c)
    return [n.trim(), cut(s.substr(c).trim(), k, max)]
  }
  /** Große Zahl, linksbündig, bei Platzmangel eine Stufe kleiner */
  function big(s, y, c) { s = '' + s; if (width(s, fo('l')) <= 70) txt(s, 8, y, 'l', c, 0); else txt(s, 8, y + 7, 'k', c, 0) }
  /** Text in höchstens zwei Zeilen ab y */
  function lines(s, y, k, c) { var n = wrap(s, k, 70), i; for (i = 0; i < n.length; i++) txt(n[i], 8, y + i * (k === 'm' ? 16 : 13), k, c, 0); return n.length }
  function box(x, y, w, h, c) { g.setColor(c).fillRect(x, y, x + w - 1, y + h - 1) }
  /** Haarlinie am linken Rand: h von oben gefüllt */
  function rail(h, c) { box(1, 8, 1, 144, 14); if (h > 0) box(1, 8, 1, Math.min(144, RBR(h)), c) }
  /** Ladestand nur, wenn er wichtig ist */
  function batt() { var b = battP || H.batt(); if (b.c || (b.p !== null && b.p <= 15)) box(74, 8, 2, 2, b.c ? 9 : 15) }

  /* ---------- Zifferblätter ---------- */
  function noTime() { txt('R\xD8K', 8, 118, 's', INK, 0); txt('in der App', 8, 132, 's', DIM, 0); txt('verbinden', 8, 144, 's', DIM, 0) }
  // Ruhe: kleine Uhrzeit, sonst nichts. Linie: der Tag als Haarlinie. Heute: Werte vom Handy. Groß: gut lesbar.
  var FACES = ['Ruhe', 'Linie', 'Heute', 'Gro\xDF']
  function face(h, m) {
    var f = cfg.face, t = p2(h) + ':' + p2(m)
    if (f === 1) { rail((h * 60 + m) / 10, 9); txt(p2(h), 8, 96, 'l', INK, 0); txt(p2(m), 8, 124, 'l', DIM, 0) }
    else if (f === 2) { txt(t, 8, 8, 'm', INK, 0); today(58) }
    else if (f === 3) { txt(p2(h), 8, 26, 'x', INK, 0); txt(p2(m), 8, 72, 'x', DIM, 0) }
    else { txt(t, 8, 126, 'k', INK, 0); txt(date(), 8, 8, 's', DIM, 0) }
  }
  /** Erholung und Belastung rechnet RØK aus. Ohne Werte von heute steht hier nichts Geschätztes. */
  function today(y) { var o = td && td[0] === dayK ? td : [0, -1, -1]; txt('Erholung', 8, y, 's', DIM, 0); txt(o[1] < 0 ? '-' : o[1], 8, y + 17, 'k', o[1] < 0 ? DIM : INK, 0); txt('Belastung', 8, y + 50, 's', DIM, 0); txt(o[2] < 0 ? '-' : ('' + o[2]).replace('.', ','), 8, y + 67, 'k', o[2] < 0 ? DIM : INK, 0) }

  /* ---------- Seiten ---------- */
  function head(s, c) { txt(s, 8, 8, 's', c || DIM, 0) }
  /** Kurzer Strich und Wort unten: Taste halten */
  function hint(s) { box(8, 134, 12, 1, 9); txt(s, 8, 139, 's', DIM, 0) }
  function drawPage(p) {
    var f = last.hr && H.now() - last.at < 36e5, w
    if (p === 'face') { if (!H.timeOk()) return noTime(); w = ls() % DAY; face(Math.floor(w / 3600), Math.floor(w / 60) % 60); return batt() }
    if (p === 'day') { head('Heute'); return today(44) }
    if (p === 'steps') { head('Schritte'); big(stepsDay, 58, INK); if (cfg.goal) { rail(144 * stepsDay / cfg.goal, 9); txt('von ' + cfg.goal, 8, 92, 's', DIM, 0) } }
    else if (p === 'hr') { head('Puls'); big(f && (!hrOn || last.at > hrOn) ? last.hr : '-', 58, INK); if (hrOn) txt('ruhig halten', 8, 92, 's', SAGE, 0); else { if (f) txt('vor ' + Math.floor((H.now() - last.at) / 6e4) + ' min', 8, 92, 's', DIM, 0); hint('messen') } }
    else if (p === 'sleep') {
      head('Schlaf'); if (cfg.sl && H.timeOk() && nightK !== dayK) sleepCalc(dayK)
      if (!cfg.sl || !night) return txt(cfg.sl ? '-' : 'aus', 8, 58, 'l', DIM, 0)
      big(Math.floor(night.min / 60) + ':' + p2(night.min % 60), 58, INK); if (night.rhr) txt('Puls ' + night.rhr, 8, 92, 's', DIM, 0)
    }
    else if (p === 'timer') { head('Pause'); big('1:30', 58, INK); hint('starten') }
    else if (p === 'train') { head('Training'); txt('Frei', 8, 58, 'k', INK, 0); hint('starten') }
    else { head('Optionen'); if (cfg.st) txt('Stealth', 8, 58, 'm', INK, 0); hint('\xF6ffnen') }
  }
  var LIST = ['face', 'day', 'steps', 'hr', 'sleep', 'train', 'timer', 'menu']

  /* ---------- Menü: tippen weiter, halten wählen ---------- */
  // Ein Eintrag je Zeile, Anzeige und Wirkung in je einer Funktion: spart auf dem Armband viel Speicher
  var MENU = ['Stealth', 'Zifferblatt', 'Helligkeit', 'Vibration', 'Armheben', 'Trennen', 'Werkstatt', 'Ger\xE4t', 'Zur\xFCck']
  function mval() {
    var b = cfg.st
    if (menu === 1) return FACES[cfg.face]; if (menu === 2) return cfg.bri + ' / 5'; if (menu === 3) return ['aus', 'zart', 'normal', 'stark'][cfg.vib]
    if (menu === 4) { if (!cfg.v) return 'lernen'; b = cfg.wr } if (menu === 5) return cfg.key ? 'gekoppelt' : 'frei'; if (menu === 6) return 'f\xFCr Updates'
    if (menu === 7) { b = H.batt(); return (b.p === null ? '--' : b.p + ' %') + ' ' + VER } if (menu === 8) return ''
    return b ? 'an' : 'aus'
  }
  function mact() {
    var m = menu
    if (m === 0) { set({ st: cfg.st ? 0 : 1 }); if (cfg.st) { menu = -1; page = 0; msg = 'Stealth an'; draw(); setTimeout(sleepNow, 1400) } }
    else if (m === 1) set({ face: (cfg.face + 1) % FACES.length })
    else if (m === 2) set({ bri: cfg.bri % 5 + 1 })
    else if (m === 3) { set({ vib: (cfg.vib + 1) % 4 }); buzz([60]) }
    else if (m === 4) { if (cfg.v) set({ wr: cfg.wr ? 0 : 1 }); else learnView() }
    else if (m === 5 && cfg.key) { set({ key: null }); authed = false; msg = 'Getrennt'; draw() }
    else if (m === 6) { msg = 'Werkstatt'; draw(); H.bench() }
    else if (m === 8) { menu = -1; draw() }
  }
  function drawMenu() { rail(144 * (menu + 1) / MENU.length, 9); lines(MENU[menu], 58, 'm', INK); txt(mval(), 8, 77, 's', DIM, 0); if (menu !== 7) hint(menu === MENU.length - 1 ? 'ja' : menu === 6 ? '\xF6ffnen' : '\xE4ndern') }
  function learnView() { msg = 'Blickhaltung'; draw(); setTimeout(function () { var v = steps.g; set({ v: [RBR(v[0]), RBR(v[1]), RBR(v[2])], wr: 1 }); buzz([60]); msg = 'Gemerkt'; draw(); setTimeout(function () { msg = ''; draw() }, 1200) }, 2500) }

  /* ---------- Training ---------- */
  // W: { id, b Beginn, n Zahl der Sätze, f Plan-Datei 0 oder 1, i aktueller Satz, d erledigte Sätze „Nummer,Zeit;“, h Puls alle 30 s, ein Zeichen je Wert }
  function cur() { var a = W && W.i < W.n ? H.plan(W.f, W.i) : null; return a ? a.split('|') : null } // Name|Art|Satz|Gewicht|Wiederholungen|Pause
  function pval() { return last.hr && H.now() - last.at < 60000 ? '' + last.hr : '-' }
  function drawTrain() {
    var s = cur(), n, x, el = hm(Math.floor(H.now() / 1000) - W.b), wu
    if (!s) { head(W.free ? el : 'Alle S\xE4tze'); big(pval(), 58, INK); txt('Puls', 8, 92, 's', DIM, 0); if (!W.free) rail(144, 9); return W.free ? hint('beenden') : txt(el, 8, 139, 's', DIM, 0) }
    // Haarlinie: wie weit das Training ist. Aufwärmsätze sandfarben.
    wu = s[1] === 'W'; rail(144 * W.i / W.n, wu ? SAND : 9); n = lines(s[0], 8, 's', INK)
    x = s[3].split(' '); if (x[0]) { big(x[0], 52, INK); txt((x[1] || '') + (s[4] ? ' \xD7 ' + s[4].replace(' Wdh.', '') : ''), 8, 86, 's', DIM, 0) } else if (s[4]) { x = s[4].split(' '); big(x[0], 52, INK); txt(x[1] === 's' ? 'Sekunden' : x.slice(1).join(' '), 8, 86, 's', DIM, 0) }
    txt(pval(), 72, 139, 's', DIM, 2); hint(wu ? 'Aufw.' : s[2])
  }
  function drawRest() {
    var l = Math.max(0, Math.ceil((rest.e - H.now()) / 1000)), s = cur()
    rail(144 * (rest.e - H.now()) / 1000 / Math.max(1, rest.d), l <= 10 ? 12 : 9); big(hm(l), 30, l <= 10 ? SAND : INK)
    if (s) { lines(s[0], 104, 's', INK); txt(s[3] || s[4], 8, 139, 's', DIM, 0) }
  }
  function beginWorkout(w) { W = { id: w.id, b: w.b, n: w.n, free: w.free }; W.f = w.f || 0; W.i = w.i || 0; W.d = w.d || ''; if (w.quiet) W.h = H.hrGet(); else { W.h = ''; H.hrNew() } W.sum = W.c = 0; W.at = H.now(); keep(); pulseOn(true); page = 0; menu = -1; msg = ''; if (!w.quiet) buzz([90]); if (!cfg.st) wake() }
  /** Laufendes Training sichern, damit ein Neustart nichts verliert */
  function keep() { H.save('w', W ? JSON.stringify({ id: W.id, b: W.b, n: W.n, f: W.f, i: W.i, d: W.d, free: W.free }) : null) }
  function endWorkout(save) {
    if (!W) return; if (W.c) { W.h += String.fromCharCode(RBR(W.sum / W.c)); W.c = 0 }
    if (save) { var l = JSON.parse(H.load('wl') || '[]'); H.save('W' + W.id, JSON.stringify({ id: W.id, b: W.b, e: Math.floor(H.now() / 1000), h: btoa(W.h) })); l.push(W.id); while (l.length > 6) { H.save('W' + l[0], null); l = l.slice(1) } H.save('wl', JSON.stringify(l)) }
    W = null; stopRest(); keep(); pulseOn(false); page = 0; msg = 'Training fertig'; buzz([120, 90, 120]); if (!cfg.st) { wake(); setTimeout(function () { msg = ''; draw() }, 1800) } else msg = ''
    if (authed) sendWorkouts()
  }
  /** Satz am Armband bestätigen: Pause beginnt sofort, das Handy erfährt es jetzt oder beim nächsten Verbinden */
  function confirmSet() {
    var s = cur(), r; if (!s) { if (W.free) endWorkout(true); return }
    W.d += W.i + ',' + Math.floor(H.now() / 1000) + ';'; r = +s[5] || 0; W.i++; keep(); buzz([70]); if (authed) sendDone(W.i - 1)
    if (r && W.i < W.n) startRest(H.now() + r * 1000, r); else draw()
  }
  function sendDone(only) { var l = W.d.split(';'), i, x; for (i = 0; i < l.length; i++) { x = l[i].split(','); if (x[1] && (only === undefined || +x[0] === only)) send({ t: 'done', w: W.id, i: +x[0], at: +x[1] }) } }
  function startRest(e, d) {
    stopRest(); rest = { e: e, d: d }; var l = e - H.now()
    if (cfg.rv && d > 20 && l > 10500) restT.push(setTimeout(function () { buzz([60]) ; if (on) draw() }, l - 10000))
    restT.push(setTimeout(function () { rest = null; restT = []; if (cfg.rv) buzz([260, 120, 260]); if (!cfg.st) wake(); else if (on) draw() }, Math.max(0, l)))
    if (!cfg.st) wake(); else if (on) draw()
  }
  function stopRest() { var i; for (i = 0; i < restT.length; i++) clearTimeout(restT[i]); restT = []; rest = null }

  /* ---------- Bildschirm ---------- */
  function draw() {
    if (!on) return; g.setColor(0).fillRect(0, 0, 79, 159)
    if (pair) { head('Code'); txt(pair.substr(0, 2), 8, 50, 'l', INK, 0); txt(pair.substr(2), 8, 80, 'l', INK, 0); txt('in R\xD8K', 8, 139, 's', DIM, 0) }
    else if (alarmAt) { head('Wecker'); big(cfg.al || '', 58, INK); txt('ber\xFChren', 8, 139, 's', DIM, 0) }
    else if (msg) lines(msg, 62, 'm', INK)
    else if (menu >= 0) drawMenu()
    else if (page === 0 && rest) drawRest()
    else if (page === 0 && W) drawTrain()
    else { drawPage(seq()[page] || 'face'); if (page) box(78, 8 + RBR(136 * page / (seq().length - 1)), 1, 8, 3) }
    H.flip()
  }
  function seq() { return W ? ['w', 'face'] : LIST }
  function live() { return rest || W || hrOn || (page && seq()[page] === 'hr') }
  function loop() { clearTimeout(tickT); if (!on) return; var n = H.now(), w = live() ? 1000 - n % 1000 : 60000 - n % 60000; tickT = setTimeout(function () { draw(); loop() }, w + 5) }
  function wake(sec) { var f = !on; if (f) { on = true; battP = H.batt(); H.lcd(true, cfg.bri) } draw(); loop(); clearTimeout(offT); offT = setTimeout(sleepNow, (sec || (rest || W ? Math.max(cfg.to, 8) : cfg.to)) * 1000) }
  function sleepNow() { clearTimeout(offT); clearTimeout(tickT); if (pair || alarmAt) return; on = false; menu = -1; msg = ''; page = 0; H.lcd(false, 0) }
  /** Muster aus Dauer an, aus, an … in Millisekunden */
  function buzz(p) { if (cfg.vib) H.vib(p, [0, 0.45, 0.75, 1][cfg.vib]) }
  function set(p) { var k; if ('al' in p) rung = -1; for (k in p) if (k in cfg) cfg[k] = p[k]; H.save('cfg', JSON.stringify(cfg)); if (on) { H.lcd(true, cfg.bri); draw() } if (authed) send({ t: 'cfg', c: pub() }) }
  function pub() { return { face: cfg.face, bri: cfg.bri, to: cfg.to, st: cfg.st, vib: cfg.vib, hr: cfg.hr, sl: cfg.sl, wr: cfg.wr, v: cfg.v ? 1 : 0, al: cfg.al, ad: cfg.ad, goal: cfg.goal, rv: cfg.rv, aw: cfg.aw, hv: cfg.hv } }

  /* ---------- Eine Taste: tippen und halten ---------- */
  function tap() {
    if (alarmAt) { alarmAt = 0; H.vib([], 0); sleepNow(); return }
    if (!on) { if (!cfg.st) wake(); return }
    if (cfg.st && menu < 0) return sleepNow()
    if (msg) { msg = ''; return wake() }
    if (menu >= 0) menu = (menu + 1) % MENU.length; else page = (page + 1) % seq().length
    wake()
  }
  function hold() {
    if (alarmAt) return tap()
    if (!on) { page = 0; buzz([25]); return wake(cfg.st ? 4 : 0) }
    if (pair) return
    if (menu >= 0) { mact(); if (on) wake(); return }
    if (page === 0 && rest) { stopRest(); buzz([40]); return wake() }
    if (page === 0 && W) { confirmSet(); if (on) wake(); return }
    // Im Stealth Mode führt langes Halten auf der Uhr direkt ins Menü
    if (cfg.st && page === 0) { menu = 0; return wake() }
    var p = seq()[page]; if (p !== 'face' && p !== 'day' && p !== 'steps' && p !== 'sleep') buzz([25])
    if (p === 'hr') measure(30, true); else if (p === 'timer') startRest(H.now() + 90000, 90); else if (p === 'menu') { menu = 0; draw() } else if (p === 'train') beginWorkout({ id: 'f' + Math.floor(H.now() / 1000), b: Math.floor(H.now() / 1000), n: 0, free: 1 })
    if (on) wake()
  }
  /** Erste Berührung länger als 550 ms zählt als Halten und wirkt sofort */
  var holdT = 0
  function key(down) { if (down) { wasDown = 1; clearTimeout(holdT); holdT = setTimeout(function () { wasDown = 0; hold() }, 550) } else { clearTimeout(holdT); if (wasDown) { wasDown = 0; tap() } } }

  /* ---------- Messen ---------- */
  var steps = new RBSteps(function (n) { stepsDay += n; if (m5) m5[0] += n })
  var meter = new RBPulse(H) // einmal beim Start, siehe Puffer in der Hardware-Anbindung
  function pulseOn(b) { if (b) { pulse = meter; pulse.reset(); H.hr(true, function (v) { meter.push(v) }) } else { H.hr(false); pulse = null } }
  var hrEnd = 0
  /** Versuch, nur wenn eingeschaltet: Nachts misst das Armband eine Minute lang die Abstände der Herzschläge. */
  function measureBeats() { beat = new RBBeat(); hrEnd = H.now() + 60000; H.hr(true, function (v) { beat.push(v, H.now()) }) }
  function measure(sec, show) { if (W) return; beat = null; hrOn = show ? H.now() : 0; hrEnd = H.now() + sec * 1000; pulseOn(true); if (show) wake(sec + 4) }
  function stopMeasure() { var b = beat && beat.end(); beat = null; if (b && m5) { m5[2] = last.hr = b[0]; last.at = H.now(); m5[5] = b[1] } hrEnd = 0; hrOn = 0; if (!W) pulseOn(false); if (on) draw() }
  var sec = 0, moving = 0, lastMi = 0
  /** Einmal pro Sekunde */
  function second() {
    var a = H.acc(), i, t = ls(), k = Math.floor(t / DAY), slot, v, mi; steps.moved = 0; for (i = 0; i < a.length; i++) steps.push(a[i][0], a[i][1], a[i][2])
    if (steps.moved > 1) { moving++; if (beat) beat.bad++ } sec++
    if (pulse && sec % (H.fast ? 2 : 4) === 0) { v = steps.moved > a.length * 0.6 ? null : pulse.calc(); if (v) { last.hr = v; last.at = H.now(); if (m5) m5[2] = v; if (W) { W.sum += v; W.c++; if (authed) send({ t: 'hr', v: v }) } if (hrOn && on) draw(); if (hrEnd && !hrOn) stopMeasure() } }
    if (hrEnd && H.now() > hrEnd) stopMeasure()
    if (W && H.now() - W.at >= 30000) { W.at += 30000; if (W.h.length < 480) { W.h += String.fromCharCode(W.c ? RBR(W.sum / W.c) : 0); i = W.h.length; if (i % 4 === 0) H.hrAdd(i - 4, W.h.substr(i - 4)) } W.sum = W.c = 0 }
    if (!H.timeOk()) return
    slot = Math.floor(t % DAY / 300)
    if (m5 && m5[3] !== slot) { H.rec(m5[4], m5[3], [Math.min(m5[0], 1023), Math.min(100, RBR(moving / 3)), m5[2], m5[5]]); m5 = null; moving = 0; if (slot === 132 || (slot > 60 && slot < 132 && slot % 6 === 0)) sleepCalc(k) }
    if (k !== dayK) { dayK = k; stepsDay = sumDay(k) }
    if (!m5) m5 = [0, 0, 0, slot, k, 0]
    mi = Math.floor(t / 60); if (mi === lastMi) mi = 0; else lastMi = mi
    if (cfg.hr && !W && !hrEnd && mi && mi % cfg.hr === 0) { if (cfg.hv && !on && (slot < 108 || slot > 264)) measureBeats(); else measure(24) }
    // Wecker: zur eingestellten Zeit, mit Zeitfenster schon vorher, sobald sich der Arm im Schlaf bewegt
    if (steps.moved > 1) mov++
    if (cfg.al && mi) { i = cfg.al.split(':'); v = i[0] * 60 + +i[1] - mi % 1440; if (cfg.ad >> (k + 4) % 7 & 1 && rung !== k && (v === 0 || (v > 0 && v <= cfg.aw && mov > 2))) { rung = k; ring() } }
    if (mi) mov = 0
    if (cfg.wr && cfg.v && !on && !cfg.st) look(); else view = null
  }
  function ring() { alarmAt = H.now(); wake(); var n = 0; (function again() { if (!alarmAt) return; if (n++ > 20) { alarmAt = 0; return sleepNow() } H.vib([400, 200, 400], 1); setTimeout(again, 2500) })() }
  /** Armheben: Die Lage nähert sich der gelernten Blickhaltung, nachdem sie deutlich davon abwich */
  function look() { var v = cfg.v, a = steps.g, d = (v[0] * a[0] + v[1] * a[1] + v[2] * a[2]) / (Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) * Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) + 0.01); if (view !== null && view < 0.65 && d > 0.88) { view = d; page = 0; return wake() } view = d > 0.65 && d < 0.88 ? view : d }
  function sumDay(k) { var i, s = 0, r; for (i = 0; i < 288; i++) { r = H.get(k, i); if (r) s += r[0] } return s }
  /** Nacht von 18 bis 12 Uhr */
  var nightK = 0
  function sleepCalc(k) { if (!cfg.sl) return; nightK = k; var l = [], i, s; for (i = 216; i < 288; i++) l.push(H.get(k - 1, i)); for (i = 0; i < 144; i++) l.push(H.get(k, i)); s = RBA.sleep(l); night = s ? { k: k, min: s.min, rhr: RBA.rest(l, s) } : null }

  /* ---------- Verbindung: eine Zeile JSON je Nachricht ---------- */
  var line0 = ''
  function send(o) { H.send(JSON.stringify(o) + '\n') }
  function rx(d) { var i; line0 += d; if (line0.length > 900) line0 = ''; while ((i = line0.indexOf('\n')) >= 0) { var s = line0.substr(0, i), o = null; line0 = line0.substr(i + 1); try { o = JSON.parse(s) } catch (e) { } if (o && o.t) cmd(o) } }
  function status() { var b = H.batt(); send({ t: 'st', v: VER, b: b.p, c: b.c ? 1 : 0, hw: H.hw, demo: H.demo ? 1 : 0, k: dayK, s: stepsDay, w: W ? W.id : null, c2: pub() }) }
  function hello() { authed = true; status() }
  function sendWorkouts() { var l = JSON.parse(H.load('wl') || '[]'), i, j, w; for (i = 0; i < l.length; i++) { w = JSON.parse(H.load('W' + l[i]) || 'null'); if (!w) continue; w.h = atob(w.h); send({ t: 'w', id: w.id, b: w.b, e: w.e, n: w.h.length }); for (j = 0; j < w.h.length; j += 48) send({ t: 'wh', id: w.id, o: j, h: btoa(w.h.substr(j, 48)) }); send({ t: 'we', id: w.id }) } }
  function cmd(o) {
    var i, l, r
    if (o.t === 'hi') { if (cfg.key && o.k === cfg.key) return hello(); authed = false; if (cfg.key) return send({ t: 'no' }); pair = '' + (1000 + Math.floor(H.rnd() * 9000)); buzz([60]); wake(60); clearTimeout(offT); offT = setTimeout(function () { pair = null; sleepNow() }, 60000); return send({ t: 'pair' }) }
    if (o.t === 'pair') { if (pair && '' + o.c === pair && ('' + o.k).length >= 8) { pair = null; set({ key: '' + o.k }); buzz([60, 60, 60]); msg = 'Verbunden'; wake(3); return hello() } if (pair) { pair = null; sleepNow() } return send({ t: 'no' }) }
    if (!authed) return send({ t: 'no' })
    if (o.t === 'time') { r = o.s * 1000 - H.now(); tz = o.z; H.setTime(o.s, o.z); if (W) W.at += r; if (rest) rest.e += r; if (hrEnd) hrEnd += r; if (hrOn) hrOn += r; H.save('tz', '' + o.z); if (on) draw() }
    else if (o.t === 'st') status()
    else if (o.t === 'cfg') { l = {}; for (i in o.c) if (i !== 'key' && i !== 'v') l[i] = o.c[i]; if (o.c.v === 0) l.v = null; if (l.st && !cfg.st) setTimeout(sleepNow, 50); set(l) }
    else if (o.t === 'day') { td = [o.k, o.r, o.s]; if (on) draw() }
    else if (o.t === 'find') { H.vib([300, 200, 300, 200, 300], 1) }
    else if (o.t === 'wo') { if (W && W.id !== o.id) endWorkout(true); sub = { id: o.id, b: o.b, n: o.n, f: W ? 1 - W.f : 0, g: 0 }; H.planNew(sub.f, o.n); if (!o.n) woDone() }
    else if (o.t === 'ws') { if (sub && o.i === sub.g) { H.planSet(sub.f, o.i, o.x, sub.n); if (++sub.g >= sub.n) woDone() } }
    else if (o.t === 'pos') { if (!W || W.id !== o.w) return; W.i = o.i; keep(); if (o.e) { if (!rest || Math.abs(rest.e - o.e) > 1500) startRest(o.e, o.d) } else if (rest) { stopRest(); if (on) draw() } else if (!cfg.st && on) wake() }
    else if (o.t === 'end') { if (W && W.id === o.w) endWorkout(true) }
    else if (o.t === 'ak') { if (W && W.id === o.w) { W.d = W.d.split(';').filter(function (x) { return x && +x.split(',')[0] !== o.i }).join(';'); if (W.d) W.d += ';'; keep() } }
    else if (o.t === 'open') { if (W && W.id === o.w) sendDone() }
    else if (o.t === 'get') { r = []; l = o.o; for (i = l; i < l + 24; i++) { var q = o.k === dayK && m5 && m5[3] === i ? null : H.get(o.k, i); r.push(q || 0) } send({ t: 'r', k: o.k, o: l, r: r }) }
    else if (o.t === 'gw') sendWorkouts()
    else if (o.t === 'dw') { l = JSON.parse(H.load('wl') || '[]').filter(function (x) { return x !== o.id }); H.save('W' + o.id, null); H.save('wl', l.length ? JSON.stringify(l) : null) }
    else if (o.t === 'forget') { set({ key: null }); authed = false; send({ t: 'bye' }) }
    else if (o.t === 'up') { r = H.update(o); send({ t: 'up', o: o.o, ok: r ? 1 : 0 }); if (r === 2) { msg = 'Aktualisiert'; wake(3); setTimeout(H.reboot, 1500) } }
  }
  function woDone() { var u = sub; sub = null; if (W && W.id === u.id) { W.f = u.f; W.n = u.n; W.b = u.b; if (W.i > W.n) W.i = W.n; keep(); if (on) draw() } else beginWorkout(u); send({ t: 'ok', w: W.id }) }
  function link(b) { linked = b; authed = false; line0 = ''; if (!b && pair) { pair = null; sleepNow() } }

  /* ---------- Start ---------- */
  function boot(done) {
    var i = 0, L = H.logo, w = L.width, y = 66; on = true; H.lcd(true, cfg.bri)
    ;(function f() {
      g.setColor(0).fillRect(0, 0, 79, 159); box(1, 80 - Math.min(72, i * 9), 1, Math.min(144, i * 18), i > 8 ? 2 : 1)
      if (i > 7) g.drawImage({ width: w, height: L.height, bpp: 2, transparent: 0, palette: pal(i < 11 ? DIM : INK), buffer: L.buffer }, 8, y)
      H.flip(); i++; if (i < 14) setTimeout(f, 45); else setTimeout(done, 1100)
    })()
  }
  function start(quick) {
    var c = H.load('cfg'), w = H.load('w'), k; if (c) try { c = JSON.parse(c); for (k in c) if (k in cfg) cfg[k] = c[k] } catch (e) { }
    if (cfg.face >= FACES.length) cfg.face = 0; tz = +(H.load('tz') || 0); if (H.timeOk()) { dayK = Math.floor(ls() / DAY); stepsDay = sumDay(dayK); sleepCalc(dayK) }
    setInterval(second, 1000); if (w) try { w = JSON.parse(w); w.quiet = 1; if (!H.timeOk() || H.now() / 1000 - w.b < 6 * 3600) beginWorkout(w) } catch (e) { }
    if (quick) { if (!cfg.st) wake() } else boot(function () { on = false; if (cfg.st && !W) H.lcd(false, 0); else wake() })
  }
  return { start: start, key: key, rx: rx, link: link, second: second, faces: FACES, ver: VER, dbg: function () { return { on: on, page: page, menu: menu, W: W, rest: rest, cfg: cfg, steps: stepsDay, hr: last, night: night, pair: pair, authed: authed, msg: msg, alarm: alarmAt, m5: m5 } } }
}
