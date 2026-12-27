import type { Row } from '../lib/types'

/* RØK COMBAT. Persönliches Technikbuch: Datenformen und reine Funktionen. */
export type Sport = 'bjj' | 'judo' | 'other'; export type Gi = 'gi' | 'nogi' | 'both'
export type Kind = 'youtube' | 'short' | 'instagram' | 'tiktok' | 'vimeo' | 'web'
export interface Mark { id: string; t: number; label: string }
export interface Video { id: string; url: string; kind: Kind; /** Eigener Titel, sonst der erkannte */ own?: string; title?: string | null; by?: string | null; notes?: string; marks?: Mark[]; fav?: boolean; /** Abfrage erledigt, auch ohne Ergebnis */ seen?: boolean }
export interface Move extends Row { name: string; alt?: string; sport?: Sport | null; cats: string[]; tags: string[]; gi?: Gi | null; desc?: string; notes?: string; created: number; fav?: boolean; videos: Video[]; /** Verbindungen gelten in beide Richtungen und stehen nur auf einer Seite */ links: string[] }
export interface Cat extends Row { name: string; color?: string | null; parent?: string | null; order: number }
/** Glied eines Systems. `from` zeigt auf den Schritt davor, mehrere mit demselben Ursprung sind Verzweigungen. */
export interface Node { id: string; move: string; from: string | null; when?: string; note?: string }
export interface System extends Row { name: string; desc?: string; notes?: string; nodes: Node[]; created: number }
export interface CombatCfg { at: number; sport?: Sport | null }

export const SPORT: Record<Sport, string> = { bjj: 'BJJ', judo: 'Judo', other: 'Andere' }; export const GI: Record<Gi, string> = { gi: 'Gi', nogi: 'No-Gi', both: 'Gi und No-Gi' }
export const SITE: Record<Kind, string> = { youtube: 'YouTube', short: 'YouTube Shorts', instagram: 'Instagram', tiktok: 'TikTok', vimeo: 'Vimeo', web: 'Webseite' }
export const COLORS = ['#98a18a', '#747c63', '#c7baa0', '#995e49', '#687a80', '#9db0b7', '#7a6f7c', '#8E8A5E', '#a5796a', '#5f7d72', '#b39b6d', '#6E7F9A']
const S = (name: string, color: string, subs: string[] = []): [string, string, string[]] => [name, color, subs]
/** Vordefinierte Kategorien. Sie werden beim Einrichten angelegt und lassen sich danach frei ändern. */
export const BASE = [S('Takedowns', '#995e49'), S('Throws', '#a5796a'), S('Guard', '#687a80', ['Closed Guard', 'Open Guard', 'Half Guard', 'Butterfly Guard', 'Spider Guard', 'De La Riva', 'X-Guard']), S('Guard Passes', '#9db0b7'), S('Sweeps', '#5f7d72'), S('Submissions', '#c7baa0', ['Chokes', 'Arm Locks', 'Leg Locks', 'Shoulder Locks', 'Wrist Locks']), S('Escapes', '#98a18a'), S('Transitions', '#8E8A5E'), S('Reversals', '#b39b6d'), S('Positions', '#6E7F9A'), S('Controls', '#7a6f7c'), S('Defense', '#747c63'), S('Counters', '#a5796a'), S('Combinations', '#5f7d72'), S('Drills', '#8E8A5E'), S('Sonstiges', '#7c7466')]
export const JUDO = [S('Te-waza', '#995e49'), S('Koshi-waza', '#a5796a'), S('Ashi-waza', '#b39b6d'), S('Sutemi-waza', '#8E8A5E'), S('Osaekomi-waza', '#6E7F9A'), S('Shime-waza', '#c7baa0'), S('Kansetsu-waza', '#9db0b7')]
const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-')
export const catRows = (l: [string, string, string[]][], from = 0): Cat[] => l.flatMap(([name, color, subs], i) => [{ id: `k-${slug(name)}`, name, color, parent: null, order: from + i }, ...subs.map((n, j) => ({ id: `k-${slug(name)}-${slug(n)}`, name: n, color: null, parent: `k-${slug(name)}`, order: j }))])

/* ---------- Kategorien ---------- */
export const colorOf = (id: string | undefined, m: Map<string, Cat>) => { const c = id ? m.get(id) : undefined; return c?.color ?? (c?.parent ? m.get(c.parent)?.color : null) ?? 'rgba(233,232,225,.28)' }
/** Beschriftung ohne Doppeltes: Ist eine Unterkategorie gewählt, steht die Hauptkategorie davor */
export const catText = (x: Pick<Move, 'cats'>, m: Map<string, Cat>) => { const l = x.cats.flatMap(i => m.get(i) ?? []); return l.filter(c => c.parent || !l.some(y => y.parent === c.id)).map(c => (c.parent && m.has(c.parent) ? `${m.get(c.parent)!.name}, ${c.name}` : c.name)).join(' / ') }
export const inCat = (x: Pick<Move, 'cats'>, id: string, m: Map<string, Cat>) => x.cats.some(c => c === id || m.get(c)?.parent === id)
export const linked = (x: Move, all: Move[]) => all.filter(y => y.id !== x.id && (x.links.includes(y.id) || y.links.includes(x.id)))

/* ---------- Links ---------- */
/** Adresse aus eingefügtem Text ziehen. Geteilte Texte enthalten oft mehr als den Link. */
export function cleanUrl(t: string): string | null { const m = t.trim().match(/https?:\/\/[^\s<>"']+/i)?.[0] ?? (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(t.trim()) ? `https://${t.trim()}` : null); if (!m) return null; try { const u = new URL(m.replace(/[),.;]+$/, '')); if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) return null; for (const k of [...u.searchParams.keys()]) if (/^(si|igsh|igshid|feature|pp|utm_.*|fbclid|gclid|_t|_r|is_from_webapp|sender_device)$/.test(k)) u.searchParams.delete(k); return u.href } catch { return null } }
export interface Ref { kind: Kind; vid?: string; start?: number }
const secs = (v: string | null) => { if (!v) return undefined; const m = v.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/); const n = m ? (+(m[1] ?? 0)) * 3600 + (+(m[2] ?? 0)) * 60 + +(m[3] ?? 0) : 0; return n || undefined }
export function readUrl(url: string): Ref {
  let u: URL; try { u = new URL(url) } catch { return { kind: 'web' } } const h = u.hostname.replace(/^(www|m|music|player)\./, ''); const p = u.pathname.split('/').filter(Boolean); const ID = /^[\w-]{11}$/; const start = secs(u.searchParams.get('t') ?? u.searchParams.get('start') ?? u.hash.replace(/^#t=/, ''))
  if (h === 'youtu.be' && ID.test(p[0] ?? '')) return { kind: 'youtube', vid: p[0], start }
  if (h === 'youtube.com' || h === 'youtube-nocookie.com') { if (p[0] === 'shorts' && ID.test(p[1] ?? '')) return { kind: 'short', vid: p[1] }; const v = u.searchParams.get('v') ?? (['live', 'embed', 'v'].includes(p[0]) ? p[1] : ''); return ID.test(v ?? '') ? { kind: 'youtube', vid: v!, start } : { kind: 'youtube' } }
  if (h === 'vimeo.com') { const v = p.find(x => /^\d{5,}$/.test(x)); return { kind: 'vimeo', vid: v, start } }
  if (h.endsWith('tiktok.com')) { const i = p.indexOf('video'); return { kind: 'tiktok', vid: i >= 0 && /^\d{10,}$/.test(p[i + 1] ?? '') ? p[i + 1] : undefined } }
  if (h === 'instagram.com') { const i = p.findIndex(x => ['reel', 'reels', 'p', 'tv'].includes(x)); return { kind: 'instagram', vid: i >= 0 && /^[\w-]{5,}$/.test(p[i + 1] ?? '') ? p[i + 1] : undefined } }
  return { kind: 'web' }
}
/** Adresse für die Wiedergabe in der App. Ohne Angabe öffnet der Link außerhalb. */
export function embed(url: string, at?: number): { src: string; tall: boolean } | null { const r = readUrl(url); const t = Math.floor(at ?? r.start ?? 0); if (!r.vid) return null; switch (r.kind) { case 'youtube': case 'short': return { src: `https://www.youtube-nocookie.com/embed/${r.vid}?playsinline=1&rel=0&autoplay=1${t ? `&start=${t}` : ''}`, tall: r.kind === 'short' }; case 'vimeo': return { src: `https://player.vimeo.com/video/${r.vid}?autoplay=1&dnt=1${t ? `#t=${t}s` : ''}`, tall: false }; case 'tiktok': return { src: `https://www.tiktok.com/player/v1/${r.vid}?autoplay=1`, tall: true }; case 'instagram': return { src: `https://www.instagram.com/reel/${r.vid}/embed/`, tall: true }; default: return null } }
/** Link nach draußen, bei Zeitstempeln gleich an die richtige Stelle */
export function outside(url: string, at?: number): string { const r = readUrl(url); if (!at || !r.vid) return url; if (r.kind === 'youtube') return `https://www.youtube.com/watch?v=${r.vid}&t=${Math.floor(at)}s`; if (r.kind === 'vimeo') return `https://vimeo.com/${r.vid}#t=${Math.floor(at)}s`; return url }
export const titleOf = (v: Video) => v.own?.trim() || v.title || (() => { try { return new URL(v.url).hostname.replace(/^www\./, '') } catch { return 'Link' } })()
export const sourceOf = (v: Video) => { const s = v.kind === 'web' ? (() => { try { return new URL(v.url).hostname.replace(/^www\./, '') } catch { return SITE.web } })() : SITE[v.kind]; return v.by ? `${s}, ${v.by}` : s }
/** Favorit zuerst, sonst eigene Reihenfolge */
export const mainVideo = (x: Pick<Move, 'videos'>) => x.videos.find(v => v.fav) ?? x.videos[0]

/* ---------- Suche und Filter ---------- */
export interface Filter { sport?: Sport | null; gi?: Gi | null; video?: 'yes' | 'no' | null; fresh?: boolean }
export const words = (x: Move, m: Map<string, Cat>) => [x.alt, ...x.cats.flatMap(c => { const k = m.get(c); return [k?.name, k?.parent ? m.get(k.parent)?.name : ''] }), ...x.tags, x.desc, x.notes, x.sport ? SPORT[x.sport] : '', x.gi ? GI[x.gi] : '', ...x.videos.flatMap(v => [v.own, v.title, v.by, v.notes, ...(v.marks ?? []).map(k => k.label)])].filter(Boolean).join(' ')
export const passes = (x: Move, f: Filter) => (!f.sport || x.sport === f.sport) && (!f.gi || x.gi === f.gi || x.gi === 'both') && (!f.video || (f.video === 'yes') === x.videos.length > 0)

/* ---------- Systeme ---------- */
export const kids = (l: Node[], id: string | null) => l.filter(n => (n.from ?? null) === id)
/** Reihenfolge zum Lesen: der erste Weg steht untereinander, Verzweigungen rücken ein */
export function flat(l: Node[]): { n: Node; depth: number; branch: boolean }[] { const out: { n: Node; depth: number; branch: boolean }[] = []; const seen = new Set<string>(); const go = (n: Node, depth: number, branch: boolean) => { if (seen.has(n.id)) return; seen.add(n.id); out.push({ n, depth, branch }); const k = kids(l, n.id); k.slice(1).forEach(c => go(c, depth + 1, true)); if (k[0]) go(k[0], depth, false) }; const ids = new Set(l.map(n => n.id)); l.filter(n => !n.from || !ids.has(n.from)).forEach((n, i) => go(n, 0, i > 0)); l.forEach(n => go(n, 0, false)); return out }
/** Glied entfernen, die folgenden hängen sich an den Schritt davor */
export const cut = (l: Node[], id: string): Node[] => { const x = l.find(n => n.id === id); return x ? l.filter(n => n.id !== id).map(n => (n.from === id ? { ...n, from: x.from } : n)) : l }
/** Glied mit dem Schritt davor tauschen. Nur Inhalt wechselt, die Verzweigungen bleiben stehen. */
export function shift(l: Node[], id: string, d: -1 | 1): Node[] { const x = l.find(n => n.id === id); const y = x && (d < 0 ? l.find(n => n.id === x.from) : kids(l, id)[0]); if (!x || !y) return l; const val = (n: Node) => ({ move: n.move, note: n.note }); return l.map(n => (n.id === x.id ? { ...n, ...val(y) } : n.id === y.id ? { ...n, ...val(x) } : n)) }
export interface Spot { n: Node; x: number; y: number }
/** Anordnung der Karte: Ebenen untereinander, Verzweigungen nebeneinander, Eltern mittig über ihren Nachfolgern */
export function layout(l: Node[], w = 150, h = 104): { spots: Spot[]; w: number; h: number } { const spots: Spot[] = []; let next = 0; let deep = 0; const seen = new Set<string>(); const go = (n: Node, y: number): number => { seen.add(n.id); deep = Math.max(deep, y); const k = kids(l, n.id).filter(c => !seen.has(c.id)); const xs = k.map(c => go(c, y + 1)); const x = xs.length ? (xs[0] + xs[xs.length - 1]) / 2 : next++; spots.push({ n, x: x * w, y: y * h }); return x }; const ids = new Set(l.map(n => n.id)); l.filter(n => !n.from || !ids.has(n.from)).forEach(n => { if (!seen.has(n.id)) go(n, 0) }); l.forEach(n => { if (!seen.has(n.id)) go(n, 0) }); return { spots, w: Math.max(1, next) * w, h: (deep + 1) * h } }
