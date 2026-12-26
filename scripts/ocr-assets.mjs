// Kopiert die lokale Texterkennung in den öffentlichen Ordner. Läuft automatisch vor jedem Build.
import { copyFileSync, mkdirSync } from 'node:fs'
mkdirSync('public/ocr', { recursive: true }); mkdirSync('public/fuel', { recursive: true })
// Barcode-Erkennung für Browser ohne eigene Schnittstelle
copyFileSync('node_modules/zxing-wasm/dist/reader/zxing_reader.wasm', 'public/fuel/zxing_reader.wasm')
const core = 'node_modules/tesseract.js-core/'
copyFileSync('node_modules/tesseract.js/dist/worker.min.js', 'public/ocr/worker.min.js')
for (const v of ['lstm', 'simd-lstm', 'relaxedsimd-lstm']) copyFileSync(`${core}tesseract-core-${v}.wasm.js`, `public/ocr/tesseract-core-${v}.wasm.js`)
copyFileSync('node_modules/@tesseract.js-data/deu/4.0.0_best_int/deu.traineddata.gz', 'public/ocr/deu.traineddata.gz')
