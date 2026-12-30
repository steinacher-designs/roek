export interface BandSet { name: string; kind: string; of: string; weight: string; reps: string; rest: number }
export interface BandConfig { face: number; bri: number; to: number; st: number; vib: number; hr: number; sl: number; wr: number; v: number; al: string | null; ad: number; goal: number; rv: number; /** Weckfenster in Minuten */ aw: number; /** Versuch: Schlagschwankung nachts */ hv: number }
export interface BandStatus { v: string; b: number | null; c: number; hw: string; demo: number; k: number; s: number; w: string | null; c2: BandConfig }
export interface BandWorkout { id: string; start: number; end: number; hr: number[] }
export type BandEvent = 'status' | 'ready' | 'pair' | 'locked' | 'denied' | 'config' | 'pulse' | 'set' | 'workout'
export type FiveMin = [steps: number, moving: number, pulse: number, hrv?: number] | null
export const latin: (s: string) => string
export const newKey: () => string
export const setLine: (s: BandSet) => string
export class BandClient {
  constructor(o: { write: (s: string) => void | Promise<void>; key?: string | null; on: (type: BandEvent, value: any) => unknown }) // eslint-disable-line @typescript-eslint/no-explicit-any
  key: string | null; ready: boolean; plan: string | null
  rx(text: string): void; hello(): void | Promise<void>; pair(code: string): Promise<string>; config(c: Partial<BandConfig>): void | Promise<void>; status(): Promise<BandStatus>; find(): void | Promise<void>; today(k: number, recovery: number | null, strain: number | null): void | Promise<void>; forget(): void | Promise<void>
  setPlan(id: string, start: number, sets: BandSet[]): Promise<void>; position(i: number, rest?: { endsAt: number; total: number } | null): void | Promise<void>; end(): void | Promise<void>; workouts(): void | Promise<void>
  day(k: number): Promise<FiveMin[]>; update(b64: string, check: number, progress?: (p: number) => void): Promise<void>
}
