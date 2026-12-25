import type { Settings } from './types'

/** Kategorien der mitgelieferten Motive. Dateien liegen unter public/avatar, Herkunft in docs/BILDNACHWEIS.md */
export const MOTIFS: { id: string; name: string; items: [string, string][] }[] = [
  { id: 'nature', name: 'Nature', items: [['n-nebelwald', 'Nebelwald'], ['n-dolomiten', 'Dolomiten'], ['n-schneeberg', 'Verschneite Berge'], ['n-nebelweg', 'Weg im Nebel'], ['n-winterwald', 'Winterwald'], ['n-kueste', 'Küste'], ['n-fels', 'Felsen am Meer'], ['n-schiefer', 'Schiefer'], ['n-see', 'Stiller See'], ['n-wasser', 'Wasseroberfläche'], ['n-brandung', 'Brandung']] },
  { id: 'abstract', name: 'Abstract', items: [['a-wald', 'Verwischter Wald'], ['a-daemmer', 'Dämmerung'], ['a-form-1', 'Organische Form'], ['a-scheibe', 'Rostrote Scheibe'], ['a-flaeche', 'Drei Flächen'], ['a-bogen', 'Bogen'], ['a-korn', 'Filmkorn'], ['a-licht', 'Unscharfes Licht']] },
  { id: 'athletics', name: 'Athletics', items: [['s-studio', 'Kraftraum'], ['s-lauf', 'Laufen'], ['s-rad', 'Rad'], ['s-ringe', 'Ringe'], ['s-strasse', 'Strecke in Bewegung'], ['s-stadion', 'Stadion'], ['s-sprossen', 'Sprossenwand'], ['s-halle', 'Halle'], ['s-wand', 'Kletterwand']] },
  { id: 'originals', name: 'RØK Originals', items: [['r-zeichen', 'Ø'], ['r-anschnitt', 'Ø im Anschnitt'], ['r-nebel', 'Ø im Nebel'], ['r-sand', 'Ø in Rost'], ['r-granit', 'Ø auf Granit'], ['r-scheiben', 'Scheiben'], ['r-schnitt', 'Schnitt'], ['r-wort', 'RØK'], ['r-wort-gross', 'Ø in Salbei']] },
]
export type Texture = 'none' | 'grain' | 'concrete' | 'stone' | 'steel'
export interface Avatar { k: 'none' | 'motif' | 'mono' | 'photo'; id?: string; color?: string; tex?: Texture; text?: string; photo?: string; sync?: boolean }
export const MONO_COLORS = ['#1b1e1a', '#4d5442', '#747c63', '#98a18a', '#c7baa0', '#dcdbd1', '#995e49', '#5d4a3e', '#687a80', '#3b4a52', '#7a6f7c', '#2f3a3a']
export const TEXTURES: [Texture, string][] = [['none', 'Glatt'], ['grain', 'Filmkorn'], ['concrete', 'Beton'], ['stone', 'Stein'], ['steel', 'Stahl']]
export const initials = (name: string) => name.trim().split(/\s+/).filter(Boolean).map(x => [...x][0]).slice(0, 2).join('').toLocaleUpperCase('de')
/** Helle oder dunkle Schrift, je nach Grund */
export const inkOn = (hex: string) => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.24 ? '#1a1d18' : '#e9e8e1' }
/** Fassung für das Konto: Das eigene Foto geht nur mit, wenn es ausdrücklich eingeschaltet ist */
export const forCloud = (a: Settings['avatar']) => (a?.k === 'photo' && !a.sync ? undefined : a)

/** Datei öffnen, richtig gedreht. Bilder größer als nötig werden schon hier verkleinert. */
export async function openPhoto(f: Blob): Promise<HTMLCanvasElement> {
  const u = URL.createObjectURL(f)
  try {
    const i = new Image(); i.src = u; await i.decode(); const s = Math.min(1, 1600 / Math.max(i.naturalWidth, i.naturalHeight)); const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(i.naturalWidth * s)); c.height = Math.max(1, Math.round(i.naturalHeight * s)); c.getContext('2d')!.drawImage(i, 0, 0, c.width, c.height); return c
  } finally { URL.revokeObjectURL(u) }
}
export interface Crop { x: number; y: number; zoom: number }
/** Verschiebung begrenzen, damit der Kreis immer gefüllt ist. x und y sind Anteile der Ausschnittsgröße. */
export function clampCrop(c: Crop, w: number, h: number): Crop {
  const zoom = Math.min(5, Math.max(1, c.zoom)); const m = Math.min(w, h); const mx = Math.max(0, ((w / m) * zoom - 1) / 2); const my = Math.max(0, ((h / m) * zoom - 1) / 2)
  return { zoom, x: Math.min(mx, Math.max(-mx, c.x)), y: Math.min(my, Math.max(-my, c.y)) }
}
/** Zuschnitt neu zeichnen und als kleines JPEG ausgeben. Durch das Neuzeichnen entfallen Ort, Kamera und alle anderen Angaben. */
export function cutPhoto(src: HTMLCanvasElement, c: Crop, size = 384): string {
  const o = document.createElement('canvas'); o.width = o.height = size; const x = o.getContext('2d')!; const k = (size / Math.min(src.width, src.height)) * c.zoom; const w = src.width * k; const h = src.height * k
  x.imageSmoothingQuality = 'high'; x.drawImage(src, (size - w) / 2 + c.x * size, (size - h) / 2 + c.y * size, w, h)
  for (const q of [0.84, 0.72, 0.6]) { const u = o.toDataURL('image/jpeg', q); if (u.length < 9e4 || q === 0.6) return u } return ''
}
