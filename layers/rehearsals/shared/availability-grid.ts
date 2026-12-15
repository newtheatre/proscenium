// P4's grid (RH-24; rule F2): the team down, days across, each cell the level over that day's usual
// call time. Busy and maybe are worded against it; a reason comes only where Availability allows.
import type { StripWord } from './strip'

export type GridLevel = 'busy' | 'maybe' | 'unknown' | 'free'
export interface GridCell { level: GridLevel, word?: StripWord, from?: number | null, until?: number | null, reason?: string }
export interface GridRequest { state: 'open' | 'closed', dueOn: string, counts: { asked: number, answered: number, lapsed: number, withdrawn: number } }
export interface AvailabilityGrid {
  period: { first: string, last: string }
  days: string[]
  people: { accountId: string, name: string, cells: GridCell[] }[]
  hidden: number
  request: GridRequest | null
}
