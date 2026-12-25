import { admin, Fail, json, serve, user } from '../_shared/util.ts'
// Konto samt aller Cloud-Daten unwiderruflich löschen. Abhängige Tabellen räumt die Datenbank über „on delete cascade“ ab.
serve(async req => {
  if (req.method !== 'POST') throw new Fail('Nicht erlaubt.', 405)
  const u = await user(req); const b = await req.json(); if (b.action !== 'delete' || b.confirm !== 'LÖSCHEN') throw new Fail('Die Bestätigung fehlt.')
  // Zuerst die Dateien aus FOR YOU., sie hängen nicht an der Datenbank
  const s = admin.storage.from('for-you')
  for (let n = 0; n < 60; n++) {
    const { data: dirs } = await s.list(u.id, { limit: 20 }); if (!dirs?.length) break; const files: string[] = []
    for (const d of dirs) { const { data } = await s.list(`${u.id}/${d.name}`, { limit: 100 }); files.push(...(data?.length ? data.map(f => `${u.id}/${d.name}/${f.name}`) : [`${u.id}/${d.name}`])) }
    const { error } = await s.remove(files); if (error) throw error
  }
  const { error } = await admin.auth.admin.deleteUser(u.id); if (error) throw error
  return json({ ok: true })
})
