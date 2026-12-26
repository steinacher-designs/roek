import { Fail, json, serve, user } from '../_shared/util.ts'
import { erase } from '../_shared/erase.ts'
// Konto samt aller Cloud-Daten unwiderruflich löschen
serve(async req => {
  if (req.method !== 'POST') throw new Fail('Nicht erlaubt.', 405)
  const u = await user(req); const b = await req.json(); if (b.action !== 'delete' || b.confirm !== 'LÖSCHEN') throw new Fail('Die Bestätigung fehlt.')
  await erase(u.id); return json({ ok: true })
})
