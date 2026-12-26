import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import pkg from './package.json' with { type: 'json' }

// Eigener Build für RØK ADMIN. Die App enthält nichts davon und umgekehrt.
const run = process.env.GITHUB_RUN_NUMBER; const version = run ? pkg.version.replace(/\d+$/, run) : pkg.version
const url = loadEnv('production', '.', 'VITE_').VITE_SUPABASE_URL ?? ''
const csp = (dev: boolean) => `default-src 'none'; script-src 'self'${dev ? " 'unsafe-inline'" : ''}; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob: ${url}; connect-src 'self' ${url}${dev ? ' ws: http:' : ''}; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'`
export default defineConfig(({ command }) => ({
  root: 'admin', base: './', envDir: '..', publicDir: 'public', define: { __APP_VERSION__: JSON.stringify(version) },
  build: { target: 'es2022', outDir: '../dist-admin', emptyOutDir: true, chunkSizeWarningLimit: 900 },
  plugins: [react(), tailwind(), { name: 'csp', transformIndexHtml: (h: string) => h.replace('<!--CSP-->', `<meta http-equiv="Content-Security-Policy" content="${csp(command === 'serve')}" />`) },
    VitePWA({ registerType: 'autoUpdate', injectRegister: false, manifest: { id: './', name: 'RØK Admin', short_name: 'RØK Admin', description: 'Verwaltung von RØK', lang: 'de', start_url: './', scope: './', display: 'standalone', background_color: '#111311', theme_color: '#111311', icons: [{ src: 'icons/admin-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icons/admin-512.png', sizes: '512x512', type: 'image/png' }, { src: 'icons/admin-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }] },
      // Nur die Oberfläche selbst. Antworten des Servers werden nie zwischengespeichert.
      workbox: { cacheId: `roek-admin-${version}`, globPatterns: ['**/*.{js,css,html,woff2,png}'], runtimeCaching: [], cleanupOutdatedCaches: true, clientsClaim: true, skipWaiting: true } })],
}))
