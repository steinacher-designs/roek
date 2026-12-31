import type { BandClient as Client, BandConfig, BandStatus, BandWorkout, FiveMin } from '../../band/link/client.js'
import { BandClient } from '../../band/link/client.js'
import * as ble from '../../band/link/bluetooth.js'
import type { Sim } from '../../band/simulator/device.js'
import { active, refFor, restSeconds } from '../lib/active'
import { typeIndex } from '../lib/calc'
import { may } from '../lib/consent'
import { db } from '../lib/db'
import { ghosts, ghostSet } from '../lib/stats'
import type { Data } from '../lib/data'
import { maxHrOf, personOf, strengthBurn } from '../lib/energy'
import { dropSource, putBody } from '../lib/sources'
import { zones } from '../lib/vital'
import type { BodyEntry, Session } from '../lib/types'
import { store, toast } from '../ui/store'
import { dayNo, dayValues, matchSession, pulseStats, shortId, signature, steps, type DayValues, type Step } from './plan'

/* Verbindung zum RØK Band. Was hier als verbunden gilt, hat das Armband selbst bestätigt.
   Werte des Simulators sind gekennzeichnet und werden nie gespeichert. */
export type Phase = 'off' | 'connecting' | 'code' | 'on'
export interface Saved { key: string | null; name: string | null; last: number | null; ver: string | null; battery: number | null; free: BandWorkout[]; deviceId?: string | null; /** Wecker am Armband, für die Schlafenszeit */ al?: string | null; ad?: number }
export interface BandState { phase: Phase; demo: boolean; status: BandStatus | null; cfg: BandConfig | null; pulse: { v: number; at: number } | null; syncing: number | null; updating: number | null; error: string | null; days: DayValues[] }
const EMPTY: BandState = { phase: 'off', demo: false, status: null, cfg: null, pulse: null, syncing: null, updating: null, error: null, days: [] }
export const band = store<BandState>(EMPTY)
export const saved = store<Saved>({ key: null, name: null, last: null, ver: null, battery: null, free: [] })
const patch = (p: Partial<BandState>) => band.set({ ...band.get(), ...p })
export async function loadBand() { const v = (await db.meta.get('band'))?.value as Saved | undefined; if (v) saved.set({ ...saved.get(), ...v }) }
const save = async (p: Partial<Saved>) => { const v = { ...saved.get(), ...p }; saved.set(v); await db.meta.put({ id: 'band', value: v }) }
const say = (e: unknown) => { const m = String((e as Error)?.message ?? e); return /cancel|chooser|User/i.test(m) && (e as Error)?.name === 'NotFoundError' ? null : /GATT|network|Bluetooth|adapter/i.test(m) ? 'Die Verbindung ist nicht zustande gekommen. Ist das Armband in der Nähe und geladen?' : m }

let client: Client | null = null; let close: (() => void) | null = null; let data: Data | null = null
export const setData = (d: Data) => { data = d }
export const canBluetooth = ble.supported

/* ---------- Verbinden ---------- */
function begin(write: (s: string) => void | Promise<void>, key: string | null, demo: boolean) { client = new BandClient({ key, write, on: (t, v) => heard(t, v, demo) }); patch({ phase: 'connecting', demo, error: null }); void client.hello() }
export async function connect(device?: ble.BleDevice) {
  try {
    const d = device ?? (await ble.choose()); disconnect(); sent = ((await db.meta.get('bandplan'))?.value as typeof sent) ?? null; patch({ phase: 'connecting', demo: false, error: null }); let text = (_: string) => {}
    const c = await ble.open(d, { onText: s => text(s), onClose: () => { if (close === c.close) { close = null; client = null; patch({ ...EMPTY }) } } }); close = c.close; text = s => client?.rx(s); begin(c.write, saved.get().key, false); void save({ name: d.name ?? 'RØK Band', deviceId: d.id })
    setTimeout(() => { if (band.get().phase === 'connecting' && close === c.close) { disconnect(); patch({ error: 'Das Gerät antwortet nicht als RØK Band. Läuft darauf schon die RØK-Software?' }) } }, 9000)
  } catch (e) { disconnect(); patch({ error: say(e) }) }
}
export function disconnect() { const c = close; close = null; client = null; c?.(); band.set({ ...EMPTY }) }
/** Einmal erlaubte Armbänder ohne neue Auswahl verbinden, sofern der Browser das kann */
export async function reconnect() { if (band.get().phase !== 'off' || !saved.get().key || !ble.supported()) return; const d = (await ble.known()).find(x => x.id === saved.get().deviceId); if (d) { await connect(d); if (band.get().error) patch({ error: null }) } }

export const sim = store<Sim | null>(null); const SIM = 'roek-band-sim'
export const buzzing = store(false); export const screen = store<{ on: boolean; level: number }>({ on: false, level: 0 })
export async function startSim(speed = 1) {
  disconnect(); sent = null; sim.get()?.stop(); const { createBand } = await import('../../band/simulator/device.js'); let mem: { store?: Record<string, string>; key?: string } = {}; try { mem = JSON.parse(localStorage.getItem(SIM) ?? '{}') } catch { /* gesperrt */ }
  const keep = (p: typeof mem) => { mem = { ...mem, ...p }; try { localStorage.setItem(SIM, JSON.stringify(mem)) } catch { /* gesperrt */ } }; let t: number | undefined
  const s: Sim = createBand({ store: mem.store, onSave: x => keep({ store: x }), timeKnown: !!mem.key, quick: true, onText: x => setTimeout(() => client?.rx(x), 12), onScreen: (on, level) => screen.set({ on, level }), onReboot: () => void startSim(),
    onVibrate: p => { clearTimeout(t); let i = 0; const f = () => { if (i >= p.length || i > 20) return buzzing.set(false); buzzing.set(i % 2 === 0); t = window.setTimeout(f, p[i++]) }; f(); try { navigator.vibrate?.(p) } catch { /* nicht unterstützt */ } } })
  s.speed(speed); sim.set(s); s.connect(); close = () => { s.disconnect(); s.stop(); if (sim.get() === s) sim.set(null); screen.set({ on: false, level: 0 }); buzzing.set(false) }; simKey = k => keep({ key: k }); begin(x => new Promise<void>(r => setTimeout(() => { s.rx(x); r() }, 3)), mem.key ?? null, true)
}
let simKey: (k: string) => void = () => {}

export async function pair(code: string) { if (!client) return; try { const k = await client.pair(code); if (band.get().demo) simKey(k); else await save({ key: k }) } catch (e) { const demo = band.get().demo; disconnect(); patch({ error: say(e), demo }) } }
/** Trennen und vergessen. Auf dem Armband verschwindet die Kopplung nur, wenn es gerade verbunden ist. */
export async function forget() { const real = !band.get().demo; if (client?.ready) await client.forget(); await new Promise(r => setTimeout(r, 300)); if (!real) { try { localStorage.removeItem(SIM) } catch { /* gesperrt */ } } disconnect(); sent = null; if (real) { await db.meta.delete('bandplan'); await save({ key: null, name: null, last: null, ver: null, battery: null, deviceId: null }) } }
export const setConfig = (c: Partial<BandConfig>) => { if (!client?.ready) return; const n = { ...band.get().cfg!, ...c }; patch({ cfg: n }); if (!band.get().demo) void save({ al: n.al, ad: n.ad }); void client.config(c) }
/** Erholung und Belastung fürs Zifferblatt. Gerechnet wird nur am Handy. */
export const sendToday = (recovery: number | null, strain: number | null) => { if (client?.ready) void client.today(dayNo(), recovery, strain) }
export const find = () => client?.find()

/* ---------- Meldungen des Armbands ---------- */
async function heard(t: string, v: any, demo: boolean) { // eslint-disable-line @typescript-eslint/no-explicit-any
  if (t === 'pair') patch({ phase: 'code' })
  else if (t === 'locked') { disconnect(); patch({ error: 'Das Armband ist mit einem anderen Gerät gekoppelt. Öffne dort oder am Armband „Trennen“ und versuche es noch einmal.' }) }
  else if (t === 'status') { patch({ status: v, cfg: v.c2 }); if (!demo) await save({ ver: v.v, battery: v.b, al: v.c2?.al, ad: v.c2?.ad }) }
  else if (t === 'config') { patch({ cfg: v }); if (!demo) await save({ al: v.al, ad: v.ad }) }
  else if (t === 'ready') { patch({ phase: 'on' }); fresh = true; if (sent && client) client.plan = sent.id
    // Zuerst treffen die Sätze ein, die ohne Handy bestätigt wurden, dann folgt der aktuelle Stand
    setTimeout(() => { void follow(active.get()); void client?.workouts() }, 500); if (!active.get()) void sync() }
  else if (t === 'pulse') patch({ pulse: { v, at: Date.now() } })
  else if (t === 'set') fromBand(v)
  else if (t === 'workout') await keepWorkout(v, demo)
}

/* ---------- Training ---------- */
/** Was das Armband zuletzt bekommen hat. Bleibt über Abbrüche und Neustarts, damit nachgemeldete Sätze ihr Ziel finden. */
let sent: { id: string; sig: string; list: Pick<Step, 'ex' | 'set' | 'done'>[]; pos: string } | null = null; let fresh = false;
const keepSent = (x: typeof sent) => { sent = x; if (!band.get().demo) void (x ? db.meta.put({ id: 'bandplan', value: { ...x, pos: '', list: x.list.map(y => ({ ex: y.ex, set: y.set, done: y.done })) } }) : db.meta.delete('bandplan')) }
 let running = false; let again = false
/** Plan und Position fürs Armband auf den Stand des laufenden Trainings bringen */
export async function follow(s: Session | null) {
  if (!client?.ready || !data) return; if (running) { again = true; return } running = true
  try {
    if (!s || s.sport !== 'strength' || s.status !== 'active') { if (sent) { keepSent(null); await client.end(); setTimeout(() => void client?.workouts(), 1500) } return }
    const id = shortId(s.id); const d = data; const l = steps(s, (x, e) => (d.settings.autoRest ? restSeconds(x, e, d.exercises.get(e.exerciseId), d.settings, refFor(d.exercises.get(e.exerciseId), d.sessions).value) : 0), (x, e) => ghostSet(ghosts(d.sessions, e.exerciseId)[0], x.type, typeIndex(e.sets, e.sets.indexOf(x)))); const sig = signature(l)
    if (!l.length) return
    if (fresh || !sent || sent.id !== id || sent.sig !== sig) { await client.setPlan(id, s.startedAt + s.pausedMs, l.map(x => x.line)); fresh = false; keepSent({ id, sig, list: l, pos: '' }) }
    const i = l.filter(x => x.done).length; const r = s.rest && s.rest.pausedLeft == null && s.rest.endsAt > Date.now() && !s.pausedAt ? { endsAt: s.rest.endsAt, total: s.rest.total } : null; const pos = `${i}/${r?.endsAt ?? 0}`
    if (sent!.pos !== pos) { sent!.pos = pos; await client.position(i, r) }
  } catch { fresh = true } finally { running = false; if (again) { again = false; void follow(active.get()) } }
}
let wait: number | undefined
export const watch = () => active.subscribe(() => { clearTimeout(wait); const s = active.get(); wait = window.setTimeout(() => void follow(active.get()), !s || (sent && s.exercises.reduce((n, e) => n + e.sets.filter(x => x.done).length, 0) !== sent.list.filter(x => x.done).length) || s.rest?.endsAt !== Number(sent?.pos.split('/')[1]) ? 30 : 900) })
/** Am Armband bestätigter Satz. Fehlen Wiederholungen oder Gewicht, erfindet RØK nichts, sondern fragt am Handy nach. */
function fromBand(m: { w: string; i: number; at: number }) {
  const s = active.get(); const d = data; if (!s || !d || !sent || shortId(s.id) !== m.w) return; const st = sent.list[m.i]; const e = s.exercises.find(x => x.id === st?.ex); const k = e?.sets.findIndex(x => x.id === st.set) ?? -1; if (!e || k < 0 || e.sets[k].done) return
  const ex = d.exercises.get(e.exerciseId); const g = ghosts(d.sessions, e.exerciseId)[0]; const ref = refFor(ex, d.sessions).value; const ok = active.complete(e.id, e.sets[k].id, { settings: d.settings, ex, ref, ghost: ghostSet(g, e.sets[k].type, typeIndex(e.sets, k)) })
  if (!ok) { toast(`${e.name}: Trag bitte die Werte zum bestätigten Satz ein`); sent.pos = ''; void follow(active.get()); return }
  const at = m.at * 1000; if (at > s.startedAt && Date.now() - at > 3000) active.update(x => { const y = x.exercises.find(z => z.id === e.id)?.sets.find(z => z.id === st.set); if (y) y.doneAt = at; if (x.rest?.setId === st.set) { x.rest.startedAt = at; x.rest.endsAt = at + x.rest.total * 1000; if (x.rest.endsAt < Date.now()) { x.rest = null } } })
}
async function keepWorkout(w: BandWorkout, demo: boolean) { if (demo || !may('health')) return; if (!(await attach(w))) await save({ free: [...saved.get().free.filter(x => x.id !== w.id), w].slice(-10) }) }
async function attach(w: BandWorkout): Promise<boolean> {
  const l = await db.sessions.where('startedAt').between(w.start * 1000 - 6 * 36e5, w.end * 1000 + 36e5).filter(s => s.status === 'done').toArray(); const s = matchSession(w, l); if (!s) return attachActivity(w)
  if (!s.watch || s.watch.source === 'band') { const p = pulseStats(w.hr); await db.sessions.update(s.id, { watch: { source: 'band', externalId: w.id, avgHr: p.avgHr, maxHr: p.maxHr, kcal: null, hr: p.avgHr ? w.hr : undefined } })
    // Mit Puls wird der Verbrauch neu geschätzt. Eigene Angaben bleiben.
    if (data && s.energy && s.energy.src !== 'own' && p.avgHr) { const x = await db.sessions.get(s.id); const b = x && strengthBurn({ ...x, energy: null }, personOf(data.settings, data.body, data.bodyWeight)); if (b) await db.sessions.update(s.id, { energy: b }) } } return true
}
/** Ausdauereinheiten ohne eigenen Puls bekommen den vom Armband. Werte einer Uhr bleiben unangetastet. */
async function attachActivity(w: BandWorkout): Promise<boolean> {
  const l = await db.activities.where('startedAt').between(w.start * 1000 - 6 * 36e5, w.end * 1000 + 36e5).toArray(); const a = matchSession(w, l.map(x => ({ ...x, endedAt: x.startedAt + x.duration * 1000 }))); if (!a) return false; if (a.avgHr) return true
  const p = pulseStats(w.hr); if (p.avgHr) await db.activities.update(a.id, { avgHr: p.avgHr, maxHr: p.maxHr, hrZones: (data && zones(w.hr, maxHrOf(data.settings))?.map(x => x * 60)) || null, hrSrc: 'band' }); return true
}
/** Noch nicht zugeordnete Aufzeichnungen erneut prüfen, etwa nachdem ein Training abgeschlossen wurde */
export async function matchFree() { const l = saved.get().free; if (!l.length) return; const left: BandWorkout[] = []; for (const w of l) if (!(await attach(w))) left.push(w); if (left.length !== l.length) await save({ free: left }) }
export const dropFree = (id: string) => save({ free: saved.get().free.filter(x => x.id !== id) })

/* ---------- Tageswerte ---------- */
export async function sync() {
  const c = client; if (!c?.ready || band.get().syncing != null) return; const demo = band.get().demo; const today = dayNo(); const last = saved.get().last; const from = demo ? today - 20 : !last ? today - 6 : Math.max(today - 20, dayNo(last) - 1); patch({ syncing: 0, error: null })
  try {
    const st = await c.status(); const raw = new Map<number, FiveMin[]>(); for (let k = from - 1; k <= today; k++) { raw.set(k, await c.day(k)); patch({ syncing: (k - from + 2) / (today - from + 2) }) }
    const days = Array.from({ length: today - from + 1 }, (_, i) => dayValues(from + i, raw.get(from + i)!, raw.get(from + i - 1)!)); days[days.length - 1].steps = st.s
    // Demowerte bleiben im Arbeitsspeicher und erscheinen nur auf der Seite des Armbands
    if (demo) patch({ days }); else { if (may('health')) await keepDays(days); const at = Date.now(); await save({ last: at, battery: st.b, ver: st.v }); await db.meta.bulkPut([{ id: 'on:band', value: true }, { id: 'last:band', value: at }]); await matchFree() }
  } catch (e) { patch({ error: say(e) }) } finally { patch({ syncing: null }) }
}
/** Im Hintergrund auffrischen, solange die Verbindung steht. Nie während eines Trainings. */
export const freshen = (min = 15) => { const b = band.get(); if (b.phase === 'on' && !b.demo && !active.get() && !document.hidden && Date.now() - (saved.get().last ?? 0) > min * 6e4) void sync() }
/** Tageswerte als Zeilen, wie sie auch von Uhren kommen. Fehlendes bleibt weg und wird nie zu null. */
export const rowsOf = (days: DayValues[]) => days.flatMap(d => ([['steps', d.steps], ['sleep', d.sleep], ['rhr', d.rhr], ['bed', d.bed], ['wake', d.wake], ['eff', d.eff], ['amin', d.amin], ['hrv', d.hrv]] as const).flatMap(([key, value]) => (value == null ? [] : [{ key, date: d.date, value }])))
export const demoBody = (days: DayValues[]): BodyEntry[] => rowsOf(days).map(x => ({ ...x, id: `${x.key}:${x.date}`, src: 'band' }))
/** Werte landen dort, wo auch Uhren ihre Werte ablegen. Welche Quelle gilt, entscheidet sources.ts. */
export async function keepDays(days: DayValues[]) {
  await putBody(rowsOf(days), 'band')
  for (const d of days) if (d.pulse.some(Boolean)) await db.meta.put({ id: `bandday:${d.date}`, value: { pulse: d.pulse, from: d.from, to: d.to, nap: d.nap ?? null } }); const cut = dayKeyBefore(60); await db.meta.where('id').between('bandday:', `bandday:${cut}`).delete()
}
/** Wecker für morgen, falls einer gestellt ist. 0 ist Montag. */
export const alarmFor = (day: string) => { const b = band.get(); const x = b.demo ? b.cfg : saved.get(); const wd = (new Date(`${day}T12:00`).getDay() + 6) % 7; return x?.al && ((x.ad ?? 127) >> wd) & 1 ? x.al : null }
const dayKeyBefore = (n: number) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10)

/* ---------- Software des Armbands ---------- */
export async function updateBand() { if (!client?.ready || active.get()) return; const b = (await import('../../band/firmware/build/bundle.json')).default; patch({ updating: 0, error: null }); try { await client.update(b.files['rb.app'], b.check, updating => patch({ updating })); toast('Software übertragen. Das Armband startet neu.') } catch (e) { patch({ error: say(e) }) } finally { patch({ updating: null }) } }
/** Alles vom Armband löschen, was RØK gespeichert hat. Trainings selbst bleiben. */
export async function wipeBand() { await dropSource('band'); await db.meta.where('id').startsWith('bandday:').delete(); await db.meta.bulkDelete(['on:band', 'last:band']); for (const s of await db.sessions.filter(x => x.watch?.source === 'band').toArray()) await db.sessions.update(s.id, { watch: null, energy: s.energy?.src === 'hr' ? null : s.energy }); for (const a of await db.activities.filter(x => x.hrSrc === 'band').toArray()) await db.activities.update(a.id, { avgHr: null, maxHr: null, hrZones: null, hrSrc: null }); await forget(); await save({ free: [] }) }
/** Technische Kennung des Armbands bleibt im Hintergrund */
export const label = (name: string | null) => (!name || /^(ROEK|Espruino|F07)/i.test(name) ? 'RØK Band' : name)
