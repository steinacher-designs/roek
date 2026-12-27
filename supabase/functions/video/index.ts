import { admin, b64, Fail, json, serve } from '../_shared/util.ts'
// Titel und Vorschaubild eines Videolinks für COMBAT. Fragt nur die offiziellen, kostenlosen Auskünfte von YouTube, Vimeo und TikTok ab. Gespeichert wird nichts.
const ASK: [RegExp, string][] = [[/^(www\.|m\.|music\.)?youtube\.com$|^youtu\.be$/, 'https://www.youtube.com/oembed?format=json&url='], [/^(www\.|player\.)?vimeo\.com$/, 'https://vimeo.com/api/oembed.json?url='], [/^(www\.|m\.|vm\.|vt\.)?tiktok\.com$/, 'https://www.tiktok.com/oembed?url=']]
const PIC = /^(i\d*\.ytimg\.com|i\.vimeocdn\.com|[a-z0-9.-]+\.tiktokcdn(-[a-z]+)?\.com)$/
const seen = new Map<string, number[]>()
const get = (u: string, o: RequestInit = {}) => fetch(u, { ...o, signal: AbortSignal.timeout(6000), headers: { accept: '*/*', 'user-agent': 'ROEK/2.9 (+https://steinacher-designs.github.io/roek/)' } })
serve(async req => {
  if (req.method !== 'POST') throw new Fail('Nicht erlaubt.', 405)
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? ''; const now = Date.now(); const l = (seen.get(ip) ?? []).filter(t => now - t < 36e5); if (l.length >= 120) throw new Fail('Zu viele Abfragen. Bitte versuche es später noch einmal.', 429); if (seen.size > 5000) seen.clear(); seen.set(ip, [...l, now])
  const { data: on } = await admin.rpc('flag_on', { p_key: 'combat' }); if (!on) throw new Fail('Gerade nicht verfügbar.', 403)
  const b = await req.json().catch(() => null); let u: URL; try { u = new URL(String(b?.url ?? '').slice(0, 500)) } catch { throw new Fail('Ungültiger Link.') }
  const a = ASK.find(x => x[0].test(u.hostname)); if (!a || u.protocol !== 'https:') return json({})
  // Kurzlinks von TikTok zeigen erst nach einer Weiterleitung auf das Video
  let link = u.href; if (/^v[mt]\./.test(u.hostname) || /^\/t\//.test(u.pathname)) { const r = await get(link, { redirect: 'manual' }).catch(() => null); await r?.body?.cancel(); const to = r?.headers.get('location'); if (to) try { const t = new URL(to); if (/(^|\.)tiktok\.com$/.test(t.hostname) && t.protocol === 'https:') link = t.origin + t.pathname } catch { /* Link bleibt */ } }
  const r = await get(a[1] + encodeURIComponent(link)).catch(() => null); if (!r?.ok) { await r?.body?.cancel(); return json({ link }) }
  const o = await r.json().catch(() => null); if (!o) return json({ link }); let pic: string | null = null
  try { const p = new URL(String(o.thumbnail_url ?? '').replace('/hqdefault.jpg', '/mqdefault.jpg')); if (p.protocol === 'https:' && PIC.test(p.hostname)) { const i = await get(p.href); const t = i.headers.get('content-type') ?? ''; if (i.ok && /^image\/(jpeg|webp|png)/.test(t) && Number(i.headers.get('content-length') ?? 0) < 6e5) { const d = new Uint8Array(await i.arrayBuffer()); if (d.length < 6e5) pic = `data:${t.split(';')[0]};base64,${b64(d)}` } else await i.body?.cancel() } } catch { /* ohne Bild */ }
  return json({ link, title: String(o.title ?? '').trim().slice(0, 200) || null, by: String(o.author_name ?? '').trim().slice(0, 80) || null, pic })
})
