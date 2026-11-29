// Screen 12: one of a person's own entries, as My entries shows it.
import type { EntryState } from './plans'

export interface MySlot { startsAt: number, endsAt: number, space: string, venue: string }
export interface MyEntry { id: string, title: string, state: EntryState, season: string, slots: MySlot[] }
