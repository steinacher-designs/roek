import type { Settings } from './types'
import { pushable, pushOn, rpc, signedIn } from './social'
/** Tägliche Erinnerung über den Server, weil Web-Apps geschlossen keine eigenen Wecker stellen können. Übertragen wird nur die Uhrzeit. */
export async function remind(s: Settings, time: string | null) {
  if (!(await signedIn(s))) { if (!time) return; throw new Error('Dafür brauchst du ein RØK-Konto.') }
  if (time) { if (!pushable()) throw new Error('Auf dem iPhone geht das nur in der installierten App.'); await pushOn(s) }
  await rpc(s, 'remind_set', { p_time: time, p_tz: Intl.DateTimeFormat().resolvedOptions().timeZone })
}
