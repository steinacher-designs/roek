// Web Push nach RFC 8291 und RFC 8292, nur mit den eingebauten Kryptofunktionen
const te = new TextEncoder()
export const b64u = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
export const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
const cat = (...a: Uint8Array[]) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length } return o }
export interface Keys { pub: string; jwk: JsonWebKey }
export async function newKeys(): Promise<Keys> { const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair; return { pub: b64u(await crypto.subtle.exportKey('raw', k.publicKey)), jwk: await crypto.subtle.exportKey('jwk', k.privateKey) } }
const hkdf = async (salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, n: number) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: salt as BufferSource, info: info as BufferSource }, await crypto.subtle.importKey('raw', ikm as BufferSource, 'HKDF', false, ['deriveBits']), n * 8))
export async function encrypt(text: string, p256dh: string, auth: string): Promise<Uint8Array> {
  const ua = unb64u(p256dh); const me = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair; const mine = new Uint8Array(await crypto.subtle.exportKey('raw', me.publicKey)); const salt = crypto.getRandomValues(new Uint8Array(16))
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', ua as BufferSource, { name: 'ECDH', namedCurve: 'P-256' }, false, []) }, me.privateKey, 256))
  const ikm = await hkdf(unb64u(auth), shared, cat(te.encode('WebPush: info\0'), ua, mine), 32); const cek = await hkdf(salt, ikm, te.encode('Content-Encoding: aes128gcm\0'), 16); const nonce = await hkdf(salt, ikm, te.encode('Content-Encoding: nonce\0'), 12)
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce as BufferSource }, await crypto.subtle.importKey('raw', cek as BufferSource, 'AES-GCM', false, ['encrypt']), cat(te.encode(text), new Uint8Array([2])) as BufferSource))
  return cat(salt, new Uint8Array([0, 0, 16, 0, mine.length]), mine, c)
}
export async function send(s: { endpoint: string; p256dh: string; auth: string }, text: string, k: Keys, sub: string): Promise<number> {
  const j = (o: unknown) => b64u(te.encode(JSON.stringify(o))); const head = `${j({ typ: 'JWT', alg: 'ES256' })}.${j({ aud: new URL(s.endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub })}`
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, await crypto.subtle.importKey('jwk', k.jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']), te.encode(head))
  const r = await fetch(s.endpoint, { method: 'POST', headers: { authorization: `vapid t=${head}.${b64u(sig)}, k=${k.pub}`, 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: '86400', urgency: 'normal' }, body: await encrypt(text, s.p256dh, s.auth) as BodyInit }); await r.body?.cancel(); return r.status
}
