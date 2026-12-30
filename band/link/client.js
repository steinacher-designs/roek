/* Gesprächspartner des Armbands auf dem Handy. Kennt nur Zeilen aus Text, der Übertragungsweg kommt von außen:
   Bluetooth (link/bluetooth.js) oder der Simulator. Wird von RØK und vom Simulator gemeinsam verwendet. */

/** Das Armband kennt nur Latin-1. Alles andere wird ersetzt oder entfällt. */
export const latin = s => String(s).replace(/[–—]/g, '-').replace(/[’‘]/g, "'").replace(/…/g, '.').normalize('NFC').replace(/[^\x20-\xff]/g, '')
export const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join('')
/** Ein Satz als Zeile fürs Armband: Name|Art|Satz|Gewicht|Wiederholungen|Pause, höchstens 63 Zeichen */
export function setLine(s) { const tail = [s.kind, s.of, s.weight, s.reps, Math.round(s.rest || 0)].map(x => latin(x).replace(/\|/g, '')).join('|'); return latin(s.name).replace(/\|/g, '').slice(0, 62 - tail.length) + '|' + tail }

export class BandClient {
  /** @param {{ write: (s: string) => void | Promise<void>, key?: string | null, on: (type: string, value: any) => void }} o */
  constructor(o) { this.o = o; this.buf = ''; this.key = o.key ?? null; this.ready = false; this.wait = []; this.work = {}; this.plan = null }
  send(m) { return this.o.write(JSON.stringify(m) + '\n') }
  /** Meldung abwarten. Ohne Antwort folgt ein Fehler statt eines erfundenen Ergebnisses. */
  ask(m, type, ok = () => true, ms = 6000) { return new Promise((res, rej) => { const w = { type, ok, res: v => { clearTimeout(t); res(v) }, rej: e => { clearTimeout(t); rej(e) } }; const t = setTimeout(() => { this.wait = this.wait.filter(x => x !== w); rej(new Error('Das Armband antwortet nicht.')) }, ms); this.wait.push(w); void this.send(m) }) }
  rx(text) { this.buf += text; let i; while ((i = this.buf.indexOf('\n')) >= 0) { const l = this.buf.slice(0, i).trim(); this.buf = this.buf.slice(i + 1); let m = null; try { m = JSON.parse(l) } catch { /* Bruchstück nach einem Abriss */ } if (m?.t) this.got(m) } }
  got(m) {
    const w = this.wait.find(x => x.type === m.t && x.ok(m)); if (w) { this.wait = this.wait.filter(x => x !== w); w.res(m) }
    if (m.t === 'st') { const first = !this.ready; this.ready = true; this.o.on('status', m); if (first) { const d = new Date(); void this.send({ t: 'time', s: Math.round(d.getTime() / 1000), z: -d.getTimezoneOffset() }); this.o.on('ready', m) } }
    else if (m.t === 'pair') this.o.on('pair', true)
    else if (m.t === 'no') { const l = this.wait; this.wait = []; l.forEach(x => x.rej(new Error('Das Armband hat abgelehnt.'))); if (!l.length) this.o.on(this.ready ? 'denied' : 'locked', true) }
    else if (m.t === 'cfg') this.o.on('config', m.c)
    else if (m.t === 'hr') this.o.on('pulse', m.v)
    else if (m.t === 'done') { this.o.on('set', m); void this.send({ t: 'ak', w: m.w, i: m.i }) }
    else if (m.t === 'w') this.work[m.id] = { id: m.id, start: m.b, end: m.e, hr: [], n: m.n }
    else if (m.t === 'wh') { const x = this.work[m.id]; if (x) for (const [i, c] of [...atob(m.h)].entries()) x.hr[m.o + i] = c.charCodeAt(0) }
    else if (m.t === 'we') { const x = this.work[m.id]; delete this.work[m.id]; if (x && x.hr.filter(v => v != null).length === x.n) Promise.resolve(this.o.on('workout', x)).then(() => this.send({ t: 'dw', id: x.id })).catch(() => {}) }
  }
  hello() { this.ready = false; return this.send({ t: 'hi', k: this.key ?? undefined }) }
  async pair(code) { const key = newKey(); const a = this.ask({ t: 'pair', c: String(code), k: key }, 'st'); await a.catch(() => { throw new Error('Der Code stimmt nicht. Bitte verbinde das Armband noch einmal.') }); this.key = key; return key }
  config(c) { return this.send({ t: 'cfg', c }) }
  status() { return this.ask({ t: 'st' }, 'st') }
  /** Erholung und Belastung des Tages. -1 heißt: noch kein Wert. */
  today(k, recovery, strain) { return this.send({ t: 'day', k, r: recovery ?? -1, s: strain ?? -1 }) }
  find() { return this.send({ t: 'find' }) }
  forget() { this.key = null; return this.send({ t: 'forget' }) }
  /** Ganzen Plan übertragen. Danach kommt das Armband auch ohne Handy zurecht. */
  async setPlan(id, start, sets) { const l = sets.map(setLine); const done = this.ask({ t: 'wo', id, b: Math.round(start / 1000), n: l.length }, 'ok', m => m.w === id, 20000); for (const [i, x] of l.entries()) await this.send({ t: 'ws', i, x }); await done; this.plan = id; await this.send({ t: 'open', w: id }) }
  position(i, rest) { return this.plan ? this.send({ t: 'pos', w: this.plan, i, ...(rest ? { e: rest.endsAt, d: rest.total } : {}) }) : undefined }
  end() { const w = this.plan; this.plan = null; return w ? this.send({ t: 'end', w }) : undefined }
  workouts() { return this.send({ t: 'gw' }) }
  /** Ein Tag mit 288 Werten zu fünf Minuten. k: Tage seit 1970 in Ortszeit. */
  async day(k) { const out = []; for (let o = 0; o < 288; o += 24) { const m = await this.ask({ t: 'get', k, o }, 'r', x => x.k === k && x.o === o); out.push(...m.r.map(x => x || null)) } return out }
  /** Neue Fassung der Armband-Software. Erst wenn die Prüfsumme stimmt, wird getauscht. */
  async update(b64, check, progress = () => {}) { const raw = atob(b64); const N = 240; for (let o = 0; o < raw.length; o += N) { const last = o + N >= raw.length; const r = await this.ask({ t: 'up', o, z: raw.length, b: btoa(raw.slice(o, o + N)), ...(last ? { c: check } : {}) }, 'up', m => m.o === o, last ? 30000 : 8000); if (!r.ok) throw new Error('Die Übertragung war fehlerhaft. Am Armband wurde nichts geändert.'); progress(Math.min(1, (o + N) / raw.length)) } }
}
