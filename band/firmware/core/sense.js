/* Schritte, Bewegung und Puls aus Rohwerten. Keine Hardwarezugriffe. */

/** Schrittzähler für 15,6 Werte je Sekunde, 8 Bit bei ±4 g (32 Stufen je g). Zählt erst nach sechs gleichmäßigen Schritten. */
function RBSteps(add) {
  var base = 32, lp = 0, up = false, hi = 0, lo = 0, since = 99, run = 0, amp = 6
  this.moved = 0; this.g = [0, 0, 32]
  this.push = function (x, y, z) {
    var m = Math.sqrt(x * x + y * y + z * z), d = m - base, t = this.g; base += d * 0.02; lp += (d - lp) * 0.55; since++
    t[0] += (x - t[0]) * 0.25; t[1] += (y - t[1]) * 0.25; t[2] += (z - t[2]) * 0.25
    if (d > 2 || d < -2) this.moved++
    if (lp > hi) hi = lp; if (lp < lo) lo = lp
    if (!up && lp > amp * 0.3) {
      up = true
      if (hi - lo >= 5) { if (since >= 4 && since <= 24) { run++; if (run === 6) add(6); else if (run > 6) add(1) } else if (since > 24) run = 1; if (since >= 4) since = 0 }
      amp += (hi - lo - amp) * 0.3; if (amp < 5) amp = 5; hi = lp; lo = lp
    } else if (up && lp < -amp * 0.1) up = false
    if (since > 24) { run = 0; amp += (6 - amp) * 0.05 }
  }
}

/** Puls aus Lichtwerten, 25 je Sekunde. Sucht die Wiederholung im Signal. Ohne klare Wiederholung oder bei Bewegung gibt es keinen Wert. */
function RBPulse(H) {
  var N = 200, buf = new Float32Array(N), n = 0, dc = null, s1 = 0, s2 = 0, hist = []
  this.q = 0
  this.reset = function () { n = 0; dc = null; s1 = s2 = 0; hist = [] }
  this.push = function (v) { if (dc === null) dc = v; dc += (v - dc) * 0.06; s1 += (v - dc - s1) * 0.5; s2 += (s1 - s2) * 0.5; if (n < N) buf[n++] = s2; else { buf.set(new Float32Array(buf.buffer, 4, N - 1)); buf[N - 1] = s2 } }
  this.calc = function () {
    var M = 38, W = N - M - 2, a, r = [], l, e0, best = -1, k, p, c, v; if (n < N) return null
    a = new Float32Array(buf.buffer, 0, W); e0 = H.conv(a, buf, 0); if (e0 <= 1e-9) return null
    for (l = 6; l <= M; l++) { c = new Float32Array(buf.buffer, l * 4, W); r[l] = H.conv(a, buf, l) / Math.sqrt(e0 * H.conv(c, c, 0) + 1e-12) }
    for (l = 7; l < M; l++) if (r[l] >= r[l - 1] && r[l] > r[l + 1] && (best < 0 || r[l] > r[best] + 0.08)) best = l
    this.q = best < 0 ? 0 : r[best]; if (this.q < 0.62) return null
    k = r[best - 1] - 2 * r[best] + r[best + 1]; p = best + (k ? 0.5 * (r[best - 1] - r[best + 1]) / k : 0); v = 1500 / p; if (v < 38 || v > 215) return null
    // Zwei aufeinanderfolgende Fenster müssen zusammenpassen
    hist.push(v); if (hist.length > 3) hist = hist.slice(1); if (hist.length < 2) return null
    c = hist[hist.length - 2]; if (Math.abs(c - v) > 12) return null
    return RBR((c + v) / 2)
  }
}
