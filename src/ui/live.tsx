import { useEffect, useRef, useState } from 'react'
import { useData } from '../lib/data'
import { active } from '../lib/active'
import { liveData, rpc, social, tick, turnOf, type Live } from '../lib/social'
import type { Session } from '../lib/types'
import { store, useStore } from './store'
import { Avatar } from './avatar'

const partner = store<{ id: string; theirs: Live['theirs']; status: Live['status']; lost: boolean } | null>(null)
/** Dezente Zeile im gemeinsamen Training. Ohne Netz läuft das eigene Training normal weiter. */
export function LivePanel({ s }: { s: Session }) {
  const st = useData().settings; const l = s.live!; const p = useStore(partner); const so = useStore(social); const data = liveData(s); const key = JSON.stringify(data); const last = useRef(''); const cur = useRef(data); cur.current = data; const fails = useRef(0); const [, up] = useState(0)
  const go = useRef(async (_: boolean) => {}); go.current = async force => {
    if (document.hidden) return; const k = JSON.stringify(cur.current); const put = force || k !== last.current
    try { const r = await rpc<Live | null>(st, 'live_put', { p_id: l.id, p_data: put ? cur.current : null }); if (put) last.current = k; fails.current = 0; if (r) partner.set({ id: l.id, theirs: r.theirs, status: r.status, lost: false }) } catch { fails.current++; if (fails.current === 3) partner.set({ id: l.id, theirs: partner.get()?.theirs ?? null, status: partner.get()?.status ?? 'active', lost: true }) } up(n => n + 1)
  }
  // Eigene Änderung kurz sammeln, sonst alle vier Sekunden nachsehen
  useEffect(() => { const t = setTimeout(() => void go.current(false), 500); return () => clearTimeout(t) }, [key])
  useEffect(() => { const i = setInterval(() => void go.current(false), 4000); const v = () => { if (!document.hidden) void go.current(true) }; document.addEventListener('visibilitychange', v); return () => { clearInterval(i); document.removeEventListener('visibilitychange', v) } }, [])
  const mine = p?.id === l.id ? p : null; const t = mine?.theirs; const d = t?.data; const now = d?.ex?.find(x => x.id === d.now); const turn = l.alternate && !t?.done ? turnOf(data, d, l.host) : null; const who = so?.duo?.other
  const text = mine?.lost ? 'Keine Verbindung, dein Training läuft weiter' : !t || mine?.status === 'invited' ? `Warten auf ${l.name}` : t.done ? `${l.name} ist fertig` : now ? `${now.name}, ${now.done} von ${now.total}${now.last ? `, ${now.last}` : ''}` : `${l.name} trainiert mit`
  return <div className="flex items-center gap-3 rounded-[22px] glass-thin px-3 py-2.5 mb-2.5" data-testid="live" role="status"><Avatar a={who?.avatar ?? undefined} name={l.name} accent={st.appearance.accent} size={34} /><span className="flex-1 min-w-0"><span className="block truncate text-[15px]">{turn === 'me' ? 'Du bist dran' : turn === 'you' ? `${l.name} ist dran` : l.name}</span><span className="sub block truncate">{text}</span></span>{turn && <span className="w-2 h-2 rounded-full mr-2" style={{ background: turn === 'me' ? 'var(--accent)' : 'rgba(233,232,225,.3)', transition: 'background-color .2s' }} />}</div>
}
/** Bei gemeinsamen Trainings nach dem Ende noch kurz auf die andere Person warten */
export function useLiveResult(id?: string | null) {
  const st = useData().settings; const s = useStore(social); const r = id ? [s?.duo?.live, ...(s?.duo?.past ?? [])].find(x => x?.id === id) : null
  useEffect(() => { if (!id || (r?.mine?.summary && r.theirs?.summary)) return; const i = setInterval(() => { if (!document.hidden && !active.get()) void tick(st) }, 8000); return () => clearInterval(i) }, [id, !!r?.mine?.summary, !!r?.theirs?.summary]) // eslint-disable-line react-hooks/exhaustive-deps
  return r ?? null
}
