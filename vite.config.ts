import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { readFileSync } from 'node:fs'
import pkg from './package.json' with { type: 'json' }

// Jede Veröffentlichung bekommt von selbst eine eigene Nummer: 2.1 aus package.json, dahinter der laufende Build auf GitHub
const run = process.env.GITHUB_RUN_NUMBER; const version = run ? pkg.version.replace(/\d+$/, run) : pkg.version
const tess = JSON.parse(readFileSync('node_modules/tesseract.js/package.json', 'utf8')).version as string

export default defineConfig({
  // Relative Pfade: läuft unter jeder GitHub-Pages-Adresse ohne Anpassung
  base: './',
  define: { __APP_VERSION__: JSON.stringify(version), __OCR_CACHE__: JSON.stringify(`roek-ocr-${tess}`) },
  worker: { format: 'es' },
  build: { target: 'es2022', chunkSizeWarningLimit: 900, // Die Demo wird als wenige Dateien veröffentlicht
    ...(process.env.VITE_DEMO ? { rolldownOptions: { output: { codeSplitting: false, entryFileNames: 'assets/roek.js', assetFileNames: 'assets/[name][extname]' } } } : {}) },
  plugins: [react(), tailwind(), VitePWA({ disable: !!process.env.VITE_DEMO,
    registerType: 'prompt', injectRegister: false,
    includeAssets: ['icons/*.png', 'icons/*.svg', 'bg/*', 'avatar/*'],
    manifest: {
      id: './', name: 'RØK Hybrid Training System', short_name: 'RØK', description: 'Trainingsbuch für Kraft und Ausdauer. Offline und privat.', lang: 'de', dir: 'ltr',
      start_url: './', scope: './', display: 'standalone', orientation: 'portrait', background_color: '#121410', theme_color: '#121410', categories: ['fitness', 'health', 'sports'],
      icons: [{ src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
      shortcuts: [{ name: 'Training wählen', url: './#/training' }, { name: 'Wochenplan', url: './#/plan' }],
    },
    workbox: {
      // Je Version ein eigener Cache. Erst wenn er vollständig ist, wartet die neue Version, vorher bleibt die alte unverändert.
      cacheId: `roek-${version}`, importScripts: ['push.js'],
      globPatterns: ['**/*.{js,css,html,woff2,webp,png,svg}'], globIgnores: ['ocr/**', 'icons/splash-*', '**/trocr*', '**/ort*', '**/html2canvas*', '**/purify*', '**/index.es-*', '**/*.woff'], maximumFileSizeToCacheInBytes: 4e6, cleanupOutdatedCaches: true, clientsClaim: true, navigateFallbackDenylist: [/\/demo(\/|$)/],
      // Texterkennung erst bei der ersten Nutzung ablegen, danach auch offline verfügbar
      runtimeCaching: [{ urlPattern: ({ url, sameOrigin }) => sameOrigin && !/\/demo\//.test(url.pathname) && /\/ocr\/|trocr|ort-/.test(url.pathname), handler: 'CacheFirst', options: { cacheName: `roek-ocr-${tess}`, expiration: { maxEntries: 20 } } }],
    },
  })],
})
