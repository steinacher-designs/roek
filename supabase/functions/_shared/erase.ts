import { admin } from './util.ts'
/** Konto samt Dateien und allen Daten entfernen. Abhängige Tabellen räumt die Datenbank selbst ab. */
export async function erase(id: string) {
  const s = admin.storage.from('for-you')
  for (let n = 0; n < 60; n++) {
    const { data: dirs } = await s.list(id, { limit: 20 }); if (!dirs?.length) break; const files: string[] = []
    for (const d of dirs) { const { data } = await s.list(`${id}/${d.name}`, { limit: 100 }); files.push(...(data?.length ? data.map(f => `${id}/${d.name}/${f.name}`) : [`${id}/${d.name}`])) }
    const { error } = await s.remove(files); if (error) throw error
  }
  for (let n = 0; n < 20; n++) { const b = admin.storage.from('studio'); const { data } = await b.list(id, { limit: 100 }); if (!data?.length) break; const { error } = await b.remove(data.map(f => `${id}/${f.name}`)); if (error) throw error }
  const { error } = await admin.auth.admin.deleteUser(id); if (error) throw error
}
