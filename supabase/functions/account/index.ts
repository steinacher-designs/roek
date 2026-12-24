import { admin, Fail, json, serve, user } from '../_shared/util.ts'
// Konto samt aller Cloud-Daten unwiderruflich löschen. Abhängige Tabellen räumt die Datenbank über „on delete cascade“ ab.
serve(async req => {
  if (req.method !== 'POST') throw new Fail('Nicht erlaubt.', 405)
  const u = await user(req); const b = await req.json(); if (b.action !== 'delete' || b.confirm !== 'LÖSCHEN') throw new Fail('Die Bestätigung fehlt.')
  const { error } = await admin.auth.admin.deleteUser(u.id); if (error) throw error
  return json({ ok: true })
})
