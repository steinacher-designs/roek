import { admin, Fail, json, serve } from '../_shared/util.ts'
// Feedback aus der App, auch ohne Konto. Grenzen je Anschluss und insgesamt prüft die Datenbank.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/; const MAX = 2 * 1024 * 1024
serve(async req => {
  if (req.method !== 'POST') throw new Fail('Nicht erlaubt.', 405)
  if (Number(req.headers.get('content-length') ?? 0) > 3.2e6) throw new Fail('Das Bild ist zu groß.', 413)
  const b = await req.json().catch(() => null); if (!b || !UUID.test(b.id) || !UUID.test(b.key)) throw new Fail('Ungültige Angaben.')
  if (b.web) return json({ ok: true }) // unsichtbares Feld, das nur Programme ausfüllen
  if (!['bug', 'better', 'wish', 'general', 'rating'].includes(b.kind)) throw new Fail('Bitte wähle eine Kategorie.')
  if (b.kind === 'rating' ? !(b.rating >= 1 && b.rating <= 5) : String(b.body ?? '').trim().length < 3) throw new Fail(b.kind === 'rating' ? 'Bitte wähle eine Bewertung.' : 'Bitte beschreib kurz, worum es geht.')
  let shot: Uint8Array | null = null
  if (b.shot) { try { shot = Uint8Array.from(atob(String(b.shot)), c => c.charCodeAt(0)) } catch { throw new Fail('Das Bild ist beschädigt.') } if (shot.length > MAX) throw new Fail('Das Bild ist zu groß.', 413); if (shot[0] !== 0xff || shot[1] !== 0xd8 || shot[2] !== 0xff) throw new Fail('Bitte nur Bilder anhängen.') }
  const t = req.headers.get('authorization')?.replace(/^Bearer /i, ''); const uid = t && t.split('.').length === 3 ? (await admin.auth.getUser(t)).data.user?.id ?? null : null
  const { data, error } = await admin.rpc('feedback_add', { p: { id: b.id, key: b.key, kind: b.kind, rating: b.rating, title: b.title, body: b.body, contact: b.contact, tech: b.tech, shot: shot ? `${b.id}.jpg` : null }, p_user: uid, p_ip: req.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? '' })
  if (error) throw new Fail(/Zu viele/.test(error.message) ? 'Du hast gerade schon mehrmals geschrieben. Bitte versuche es in einer Stunde noch einmal.' : 'Das hat nicht geklappt. Bitte versuche es später noch einmal.', /Zu viele/.test(error.message) ? 429 : 500)
  if (shot && data != null) { const { error: e } = await admin.storage.from('feedback').upload(`${b.id}.jpg`, shot, { contentType: 'image/jpeg', upsert: false }); if (e) return json({ ok: true, shot: false }) }
  return json({ ok: true })
})
