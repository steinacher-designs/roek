import { useEffect } from 'react'
import type { Settings } from './types'
import { active, useActive } from './active'
import { restLeft } from './calc'
import { useNow } from '../ui/store'
import { db } from './db'
import { dayKey } from './format'

let audio: AudioContext | null = null
/** iOS erlaubt Ton erst nach einer Berührung, deshalb wird der Kontext beim ersten Tipp vorbereitet */
export function unlockAudio() { try { audio ??= new AudioContext(); void audio.resume() } catch { /* nicht verfügbar */ } }
export function beep() { if (!audio) return; const t = audio.currentTime; for (const [o, f] of [[0, 660], [0.17, 880]]) { const g = audio.createGain(); const s = audio.createOscillator(); s.frequency.value = f; g.gain.setValueAtTime(0, t + o); g.gain.linearRampToValueAtTime(0.16, t + o + 0.01); g.gain.exponentialRampToValueAtTime(0.0008, t + o + 0.15); s.connect(g).connect(audio.destination); s.start(t + o); s.stop(t + o + 0.16) } }
/** Leiser Einzelton am Ende einer Aufwärmübung */
export function chime() { unlockAudio(); if (!audio) return; const t = audio.currentTime; const g = audio.createGain(); const s = audio.createOscillator(); s.type = 'sine'; s.frequency.value = 523; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.13, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0006, t + 0.7); s.connect(g).connect(audio.destination); s.start(t); s.stop(t + 0.75) }
export const buzz = (st: Settings, p: number | number[] = 8) => { if (st.haptics) navigator.vibrate?.(p) }
export async function askNotify(): Promise<boolean> { if (!('Notification' in window)) return false; return (Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission()) === 'granted' }
export async function notify(title: string, body: string, tag: string) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  const o = { body, tag, icon: `${import.meta.env.BASE_URL}icons/icon-192.png`, badge: `${import.meta.env.BASE_URL}icons/badge.png` }
  try { const r = await navigator.serviceWorker?.getRegistration(); if (r) await r.showNotification(title, o); else new Notification(title, o) } catch { /* vom System unterbunden */ }
}
export function useEffects(st: Settings) {
  const s = useActive(); const now = useNow()
  useEffect(() => { if (st.sound || st.flowSound) { const f = () => unlockAudio(); addEventListener('pointerdown', f, { once: true }); return () => removeEventListener('pointerdown', f) } }, [st.sound, st.flowSound])
  useEffect(() => {
    const r = s?.rest; if (!r || r.fired || r.pausedLeft != null || restLeft(r, now) > 0) return
    const late = now - r.endsAt > 4000
    active.update(x => { if (x.rest) x.rest.fired = true })
    if (late) return
    if (st.haptics) navigator.vibrate?.([90, 60, 90]); if (st.sound) beep()
    if (st.notify && document.hidden) void notify('Pause beendet', `Weiter mit ${s!.exercises.find(e => e.id === s!.focus)?.name ?? s!.name}`, 'rest')
  }, [s, now, st])
  // Bildschirm während des Trainings anlassen
  const on = !!s && !s.pausedAt && st.wakeLock
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return
    let l: WakeLockSentinel | null = null; let dead = false
    const get = () => { if (!document.hidden) navigator.wakeLock.request('screen').then(x => { if (dead) void x.release(); else l = x }).catch(() => {}) }
    get(); document.addEventListener('visibilitychange', get)
    return () => { dead = true; document.removeEventListener('visibilitychange', get); void l?.release() }
  }, [on])
  // Trainingserinnerung, solange die App geöffnet oder im Hintergrund aktiv ist
  const minute = Math.floor(now / 60000)
  useEffect(() => {
    if (!st.reminders.on) return
    void (async () => {
      const t = dayKey(); const [h, m] = st.reminders.time.split(':').map(Number); const d = new Date()
      if (d.getHours() * 60 + d.getMinutes() < h * 60 + m || (await db.meta.get('reminded'))?.value === t) return
      const open = (await db.plan.where('date').equals(t).toArray()).filter(p => !p.rest && !p.skipped && !p.sessionId && !p.activityId)
      await db.meta.put({ id: 'reminded', value: t })
      if (open.length) await notify('Heute geplant', open.map(p => p.name).join(', '), 'reminder')
    })()
  }, [minute, st.reminders.on, st.reminders.time])
}
