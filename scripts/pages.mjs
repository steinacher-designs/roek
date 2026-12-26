// Legt die Demo nach dist/demo und ergänzt die Linkvorschau für WhatsApp und Co.
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
rmSync('dist/demo', { recursive: true, force: true }); cpSync('demo', 'dist/demo', { recursive: true })
for (const f of readdirSync('dist/demo')) if (/^(sw\.js|workbox-.*|manifest\.webmanifest)$/.test(f)) rmSync(`dist/demo/${f}`)
for (const f of readdirSync('dist/demo/icons')) if (f.startsWith('splash-')) rmSync(`dist/demo/icons/${f}`)
// Verwaltung als eigene Anwendung daneben, mit eigenem Service Worker
rmSync('dist/admin', { recursive: true, force: true }); cpSync('dist-admin', 'dist/admin', { recursive: true })
const [owner, repo] = (process.env.GITHUB_REPOSITORY ?? '').split('/')
const site = owner ? `https://${owner.toLowerCase()}.github.io/${repo}/` : ''
const card = (title, text, url) => site ? `<meta property="og:type" content="website" /><meta property="og:title" content="${title}" /><meta property="og:description" content="${text}" /><meta property="og:url" content="${url}" /><meta property="og:image" content="${site}icons/icon-512.png" />` : ''
const edit = (f, title, text, url, demo) => {
  let h = readFileSync(f, 'utf8')
  if (demo) h = h.replace(/\s*<link[^>]*(apple-touch-startup-image|rel="manifest")[^>]*>/g, '')
  h = h.replace(/<title>.*?<\/title>/, m => m + card(title, text, url)); writeFileSync(f, h)
}
edit('dist/demo/index.html', 'RØK', 'Trainingsbuch für Kraft und Ausdauer.', `${site}demo/`, true)
if (!existsSync('dist/index.html')) throw new Error('dist fehlt')
