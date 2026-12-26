import 'fake-indexeddb/auto'
import { CATS, log } from '../src/lib/consent'
// Rechenregeln werden mit Einwilligung geprüft, das Verhalten ohne in consent.test.ts
log.set([{ id: 'test', at: 1, policy: '1.0', how: 'all', cats: Object.fromEntries(CATS.map(c => [c, { on: true, v: 1 }])) }])
