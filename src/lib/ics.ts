import type { PlanEntry } from './types'
const p = (n: number) => String(n).padStart(2, '0')
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n')
/** Kalenderdatei mit Erinnerung: funktioniert auf iOS und Android auch bei geschlossener App */
export function planIcs(entries: PlanEntry[], time: string, now = new Date()): string {
  const st = `${now.getUTCFullYear()}${p(now.getUTCMonth() + 1)}${p(now.getUTCDate())}T${p(now.getUTCHours())}${p(now.getUTCMinutes())}00Z`; const [h, m] = time.split(':').map(Number)
  const ev = entries.filter(e => !e.rest && !e.skipped).map(e => { const d = e.date.replace(/-/g, ''); return ['BEGIN:VEVENT', `UID:${e.id}@roek`, `DTSTAMP:${st}`, `DTSTART:${d}T${p(h)}${p(m)}00`, 'DURATION:PT1H', `SUMMARY:${esc(e.name)}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.name)}`, 'TRIGGER:-PT30M', 'END:VALARM', 'END:VEVENT'].join('\r\n') })
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ROEK//Trainingsplan//DE', 'CALSCALE:GREGORIAN', ...ev, 'END:VCALENDAR', ''].join('\r\n')
}
