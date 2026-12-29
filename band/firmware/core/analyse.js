/* Auswertung der gespeicherten 5-Minuten-Werte. Läuft gleich auf dem Armband, im Simulator und in RØK.
   Ein Wert: [Schritte, Anteil der Sekunden mit Bewegung in Prozent, Puls oder 0]. null = nichts aufgezeichnet.
   Die Schwellen sind Startwerte und müssen am echten Gerät überprüft werden. */
var RBA = {
  /** Mittlere gewichtete Bewegung rund um einen Abschnitt */
  calm: function (l, i) { var s = 0, w = [0.1, 0.2, 0.5, 0.2], k, x; for (k = 0; k < 4; k++) { x = l[i + k - 2]; s += w[k] * (x ? x[1] : 0) } return s },
  /** Abgelegt: 90 Minuten ohne jede Bewegung und ohne Puls. Wer schläft, bewegt sich zwischendurch. */
  worn: function (l) {
    var out = [], i, j, k; for (i = 0; i < l.length; i++) out.push(!!l[i])
    for (i = 0; i < l.length; i = j + 1) { j = i; while (j < l.length && l[j] && !l[j][1] && !l[j][2]) j++; if (j - i >= 18) for (k = i; k < j; k++) out[k] = false }
    return out
  },
  /** Längster Schlaf im übergebenen Zeitraum: {a, b, min} oder null. min zählt nur ruhige Abschnitte. */
  sleep: function (l) {
    var w = RBA.worn(l), best = null, a = -1, n = 0, gap = 0, last = 0, i, q
    for (i = 0; i <= l.length; i++) {
      q = i < l.length && w[i] && l[i][0] < 25 && RBA.calm(l, i) < 9
      if (q) { if (a < 0) { a = i; n = 0 } n++; gap = 0; last = i } else if (a >= 0 && (++gap > 6 || i >= l.length || !w[i])) { if (n >= 24 && (!best || n * 5 > best.min)) best = { a: a, b: last + 1, min: n * 5 }; a = -1; gap = 0 }
    }
    return best
  },
  /** Ruhepuls: niedrigstes Mittel aus drei aufeinanderfolgenden Messungen im Schlaf, erst ab sechs Messungen */
  rest: function (l, s) {
    var v = [], i, m = null, x; if (!s) return null
    for (i = s.a; i < s.b; i++) if (l[i] && l[i][2]) v.push(l[i][2])
    if (v.length < 6) return null
    for (i = 2; i < v.length; i++) { x = (v[i] + v[i - 1] + v[i - 2]) / 3; if (m === null || x < m) m = x }
    return RBR(m)
  }
}
/** Prüfsumme für neue Fassungen, ohne Hilfsfunktionen des Systems */
function RBC(s) { var i, j, p, n, c = 7; for (i = 0; i < s.length; i += 64) { p = s.substr(i, 64); if (E.sum) n = E.sum(p); else for (n = j = 0; j < p.length; j++) n += p.charCodeAt(j); c = (c * 31 + n * (i / 64 % 251 + 1)) % 8388593 } return c }
/** Espruino rundet halbe Werte anders als Browser, deshalb eigene Rundung */
function RBR(x) { return Math.floor(x + 0.500001) }
