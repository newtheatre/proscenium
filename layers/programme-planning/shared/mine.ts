// Screen 12: one of a person's own entries, as My entries shows it.
import type { EntryState } from './plans'

export interface MySlot { startsAt: number, endsAt: number, space: string, venue: string }
/**
 * `responseId` is the proposal the person sent through the call, read back under My forms; null otherwise.
 * `links` are where else they deal with it once accepted (PP-43), such as their engagement with the theatre.
 */
export interface MyEntry { id: string, title: string, state: EntryState, season: string, responseId: string | null, slots: MySlot[], links: { to: string, labelKey: string }[] }
