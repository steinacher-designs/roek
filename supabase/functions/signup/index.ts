import { admin, Fail, json, serve } from '../_shared/util.ts'
// Konto anlegen ohne Bestätigungsmail. Der kostenlose Maildienst von Supabase stellt nur an das eigene Team zu,
// neue Konten blieben sonst für immer unbestätigt. Ist die Registrierung im Projekt abgeschaltet, gilt das auch hier.
const HOUR = 36e5; const PER_IP = 5; const TOTAL = 30
const digest = async (t: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('')
serve(async req => {
  if (req.method !== 'POST') throw new Fail('Nicht erlaubt.', 405)
  const b = await req.json().catch(() => ({})); const email = String(b.email ?? '').trim().toLowerCase(); const password = String(b.password ?? '')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 200) throw new Fail('Diese E-Mail-Adresse stimmt nicht.')
  if (password.length < 8 || password.length > 72) throw new Fail('Das Passwort braucht 8 bis 72 Zeichen.')
  const url = Deno.env.get('SUPABASE_URL')!; const set = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: req.headers.get('apikey') ?? '' } }); if (!set.ok) throw new Fail('Nicht erlaubt.', 401)
  if ((await set.json()).disable_signup) throw new Fail('Neue Konten sind gerade nicht möglich.', 403)
  const { data: open, error: fe } = await admin.rpc('flag_on', { p_key: 'signup' }); if (fe) throw fe; if (!open) throw new Fail('Neue Konten sind gerade nicht möglich.', 403)
  // Bremse gegen massenhaftes Anlegen. Gespeichert wird nur ein Prüfwert der Adresse, höchstens eine Stunde.
  const ip = await digest(`${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''}|${req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? ''}`)
  await admin.from('signup_log').delete().lt('created_at', new Date(Date.now() - HOUR).toISOString())
  const { data: log, error: le } = await admin.from('signup_log').select('ip'); if (le) throw le
  if (log.length >= TOTAL || log.filter(x => x.ip === ip).length >= PER_IP) throw new Fail('Zu viele neue Konten in kurzer Zeit. Bitte versuche es in einer Stunde noch einmal.', 429)
  const { error: ie } = await admin.from('signup_log').insert({ ip }); if (ie) throw ie
  const { error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
  if (error) { if (/already|registered|exists/i.test(error.message)) throw new Fail('Für diese E-Mail gibt es schon ein Konto. Melde dich an.', 409); if (/password/i.test(error.message)) throw new Fail('Das Passwort ist zu kurz oder zu einfach.'); throw error }
  return json({ ok: true })
})
