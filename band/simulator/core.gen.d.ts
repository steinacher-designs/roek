import type { Analyse } from './device.js'
export const VERSION: string
/** Prüfsumme des Quelltexts, aus dem diese Fassung gebaut wurde */
export const SOURCE: string
export const makeCore: (...a: any[]) => { app: any; RBA: Analyse; RBC: (s: string) => number; RBSteps: any; RBPulse: any } // eslint-disable-line @typescript-eslint/no-explicit-any
