export interface BleDevice { id: string; name?: string }
export const NAMES: string[]
export const supported: () => boolean
export const choose: () => Promise<BleDevice>
export const known: () => Promise<BleDevice[]>
export const open: (device: BleDevice, o: { onText: (s: string) => void; onClose: () => void }) => Promise<{ write: (s: string) => Promise<void>; close: () => void }>
