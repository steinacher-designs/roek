import type { FiveMin } from '../link/client.js'
export const VERSION: string
export interface Sim {
  demo: { pulse: number; mode: 'still' | 'walk' | 'lift'; battery: number; charging: boolean }
  analyse: Analyse; show(c: HTMLCanvasElement | null): void; press(): void; release(): void; speed(n: number): void; now(): number; connect(): void; disconnect(): void; rx(s: string): void; stop(): void
  app: { dbg(): Record<string, any> } // eslint-disable-line @typescript-eslint/no-explicit-any
}
export interface Analyse { sleep(l: FiveMin[]): { a: number; b: number; min: number } | null; rest(l: FiveMin[], s: { a: number; b: number; min: number } | null): number | null; worn(l: FiveMin[]): boolean[] }
export const createBand: (o: { canvas?: HTMLCanvasElement | null; store?: Record<string, string>; onSave?: (s: Record<string, string>) => void; onText?: (s: string) => void; onVibrate?: (p: number[], strength: number) => void; onScreen?: (on: boolean, level: number) => void; onReboot?: () => void; quick?: boolean; timeKnown?: boolean }) => Sim
