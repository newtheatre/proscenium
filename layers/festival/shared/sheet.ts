// A venue-day sheet as the console draws it (VD-1 to VD-5): the running order, the sections other
// modules give, and the day's notes.
import type { GetIn } from './timetable'

export interface SheetListing { spaceId: string, space: string, venue: string, operatingDay: string, performances: number }

export interface RunningItem {
  id: string
  title: string
  startsAt: number
  endsAt: number
  dropIn: boolean
  cancelled: boolean
  lineUp: string[]
  access: string[]
  getIn: GetIn | null
}

export type SheetCell = string | number | null

export interface SheetSectionView {
  id: string
  label: string
  columns: string[]
  /** Null when the section failed or was too slow: "Not available just now". */
  rows: SheetCell[][] | null
}

export interface SheetNote { id: string, body: string, author: string | null, createdAt: number }

export interface Sheet {
  festivalId: string
  festival: string
  spaceId: string
  space: string
  venue: string
  operatingDay: string
  timeZone: string
  running: RunningItem[]
  sections: SheetSectionView[]
  notes: SheetNote[]
  canNote: boolean
}
