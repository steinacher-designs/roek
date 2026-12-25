import { admin, APP_URL, json, serve, user } from '../_shared/util.ts'
import { newKeys, send, type Keys } from './webpush.ts'
// Verschickt wartende Hinweise aus DUO und BATTLE. Der Schlüssel entsteht beim ersten Aufruf und bleibt auf dem Server.
const keys = async (): Promise<Keys> => { const a = await admin.rpc('push_keys', { p: null }); if (a.error) throw a.error; if (a.data) return a.data; const b = await admin.rpc('push_keys', { p: await newKeys() }); if (b.error) throw b.error; return b.data }
/** Nur echte Push-Dienste der Browser anschreiben */
const OK = /^https:\/\/([a-z0-9-]+\.)*(push\.apple\.com|googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)\//
serve(async req => {
  await user(req); const b = await req.json(); const k = await keys(); if (b.action === 'key') return json({ key: k.pub })
  const { data, error } = await admin.rpc('push_take'); if (error) throw error; let sent = 0
  await Promise.all((data as { body: string; url: string; endpoint: string; p256dh: string; auth: string }[]).map(async n => { if (!OK.test(n.endpoint)) return; const s = await send(n, JSON.stringify({ body: n.body, url: n.url }), k, APP_URL).catch(() => 0); if (s === 404 || s === 410) await admin.rpc('push_gone', { p_endpoint: n.endpoint }); if (s >= 200 && s < 300) sent++ }))
  return json({ sent })
})
