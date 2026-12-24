import { useId } from 'react'

/** Das Ø: geschlossener Ring wie eine Hantelscheibe, vom Schrägstrich sauber durchtrennt */
export function Mark({ size = 24, className }: { size?: number; className?: string }) {
  const id = useId()
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={className} aria-hidden>
      <mask id={id}><rect width="100" height="100" fill="#fff" /><path d="M22 104 78 -4" stroke="#000" strokeWidth="21" /></mask>
      <circle cx="50" cy="50" r="36" fill="none" stroke="currentColor" strokeWidth="14" mask={`url(#${id})`} />
      <path d="M24.6 99 75.4 1" stroke="currentColor" strokeWidth="9" />
    </svg>
  )
}
export function Wordmark({ height = 19, className }: { height?: number; className?: string }) {
  const id = useId()
  return (
    <svg height={height} width={height * 2.36} viewBox="0 0 236 100" className={className} role="img" aria-label="RØK" fill="none" stroke="currentColor" strokeWidth="14">
      <mask id={id}><rect x="60" y="-10" width="120" height="120" fill="#fff" stroke="none" /><path d="M88 108 148 -8" stroke="#000" strokeWidth="21" /></mask>
      <path d="M7 100V7h27a21.5 21.5 0 0 1 0 43H7M33 50l23 50" strokeLinejoin="miter" />
      <circle cx="118" cy="50" r="43" mask={`url(#${id})`} />
      <path d="M92 100 144 0" strokeWidth="9" />
      <path d="M181 0v100M228 0l-36 50 36 50" />
    </svg>
  )
}
const I = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
/** Eigene Zeichen für die Trainingsarten */
export function SportIcon({ sport, size = 22 }: { sport: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...I} aria-hidden>
      {sport === 'strength' ? <><path d="M2.5 12h2M19.5 12h2M8.5 12h7" /><rect x="4.5" y="8" width="1.8" height="8" rx=".9" /><rect x="6.8" y="5.5" width="2.2" height="13" rx="1.1" /><rect x="15" y="5.5" width="2.2" height="13" rx="1.1" /><rect x="17.7" y="8" width="1.8" height="8" rx=".9" /></>
        : sport === 'run' ? <><path d="M3 16.5c2.5.2 4-1.6 4.6-4L9 7l3.2 3.4c1 1 2.2 1.7 3.6 2l2.5.5c1.6.4 2.7 1.6 2.7 3.1H3Z" /><path d="M3 19.2h18M12.2 10.4l-1.6 1.5M14.2 11.8l-1.4 1.4" /></>
          : sport === 'ride' ? <><circle cx="6" cy="15.5" r="4" /><circle cx="18" cy="15.5" r="4" /><path d="m6 15.5 3.4-7h5.8L18 15.5M9.4 8.5 12.5 15.5 15.2 8.5M8.2 6.5h2.6M15.2 8.5l-.7-2.3h2" /></>
            : <><circle cx="12" cy="12" r="8.5" /><path d="M8.5 12h7" /></>}
    </svg>
  )
}
