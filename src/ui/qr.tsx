import { useMemo } from 'react'
import qrcode from 'qrcode-generator'
/** QR-Code als eine Fläche, helle Karte für sicheres Lesen */
export function Qr({ text, size = 190 }: { text: string; size?: number }) {
  const { n, d } = useMemo(() => { const q = qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(); let d = ''; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`; return { n, d } }, [text])
  return <svg width={size} height={size} viewBox={`-3 -3 ${n + 6} ${n + 6}`} role="img" aria-label="QR-Code mit dem Einladungslink" className="rounded-[22px]"><path d={`M-3-3h${n + 6}v${n + 6}h-${n + 6}z`} fill="#e9e8e1" /><path d={d} fill="#171a16" shapeRendering="crispEdges" /></svg>
}
