// Startschutz: Nach drei Starts ohne 30 Sekunden Laufzeit bleibt das Programm aus. Dann ist die Konsole für die Reparatur frei.
// rb.a nennt den Platz (0 oder 1) und die Länge des Programms.
eval((function () {
  var S = require('Storage'), n = +(S.read('rb.n') || 0), a = (S.read('rb.a') || '').split(',')
  if (n > 2 || !a[1]) { NRF.setAdvertising({}, { name: 'ROEK Werkstatt' }); return '' }
  S.write('rb.n', '' + (n + 1)); setTimeout(function () { require('Storage').erase('rb.n') }, 30000); return E.memoryArea(0x4b000 + (13 + 7 * a[0]) * 4096, +a[1])
})())
