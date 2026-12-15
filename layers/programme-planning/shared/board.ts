// The board's answer (PP-03), shared by the server and the screen.
import type { Warning } from './warnings'

export interface BoardSpace { id: string, name: string, venue: string, exclusive: boolean }
/** A board day; `label` is a festival day's own name (PP-29). */
export interface BoardDay { day: string, start: number, end: number, label?: string | null }
export interface BoardItem {
  kind: string
  module: string
  from: number
  to: number
  day: string
  lastDay: string
  yields: boolean
  record: { type: string, id: string }
  label: string | null
  /** Set when the item is one of this plan's own placements. */
  placement: { entryId: string, title: string, warnings: Warning[], preferMet: boolean } | null
  /** Set when the item is one of this plan's pencils (P1); option 2 or 3 is an alternative. Its warnings are all notes. */
  pencil: { entryId: string, title: string, option: number, warnings: Warning[] } | null
  /** This plan's acts in the performance's line-up, in order (PP-18); a pencilled one's `itemId` is its pencil. */
  lineUp: { itemId: string, entryId: string, title: string, pencil: boolean }[]
}
export interface BoardAnswer {
  plan: { id: string, version: number, state: string, boardFrom: string, boardTo: string }
  days: BoardDay[]
  /** The day before and after the stretch read, inside the board's days. */
  before: string | null
  after: string | null
  spaces: BoardSpace[]
  occupancy: { spaceId: string, items: BoardItem[] }[]
}

export const BOARD_MAX_DAYS = 14 // not-policy: PP-03's one read

/** What the place dialogue is for: placing an accepted entry or pencilling a candidate, or moving a draft or a pencil. */
export type PlaceTarget
  = | { kind: 'place' | 'pencil', entryId: string, title: string }
    | { kind: 'move', performanceId: string, title: string, spaceId: string, startsAt: number }
    | { kind: 'move-pencil', pencilId: string, title: string, spaceId: string, startsAt: number }

/** An entry as the board's tray lists it (W9). */
export interface TrayEntry { id: string, title: string, state: 'candidate' | 'accepted' | 'declined' | 'withdrawn', minutes: number | null, shape: 'timed' | 'drop-in', performancesWanted: number, placed: number, inTray: boolean }
