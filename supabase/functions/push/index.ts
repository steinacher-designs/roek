import { admin, json, serve, user } from '../_shared/util.ts'
import { drain, keys } from '../_shared/pushes.ts'
serve(async req => {
  const b = await req.json().catch(() => ({}))
  // Zeitgesteuerter Aufruf aus der Datenbank, ausgewiesen durch einen zufälligen Schlüssel, der nur dort liegt
  if (b.action === 'cron') { const { data } = await admin.rpc('push_cron', { p_key: String(b.key ?? '') }); return data === true ? json({ sent: await drain() }) : json({ error: 'Nicht erlaubt.' }, 403) }
  await user(req); return json(b.action === 'key' ? { key: (await keys()).pub } : { sent: await drain() })
})
