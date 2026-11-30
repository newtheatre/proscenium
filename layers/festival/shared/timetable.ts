// The public timetable (part 3, TT-1 to TT-8): what a festival's pages read, and the rules for what
// is on now and next, shared by the server and the pages.
import type { FestivalDay, FestivalMap, FestivalState } from './festival'

/** TT-7: how to get in, from the booking answer for the performance. */
export const GET_IN = ['turn-up', 'free', 'tickets', 'full', 'elsewhere'] as const
export type GetIn = typeof GET_IN[number]

/** The column a performance in no shown column falls under (TT-3). */
export const OTHER = 'other'

export interface TimetableColumn { id: string, label: string, colour: string | null }

export interface TimetableEntry {
  id: string
  productionSlug: string
  title: string
  category: string | null
  startsAt: number
  endsAt: number
  doorsAt: number | null
  dropIn: boolean
  cancelled: boolean
  column: string
  space: string
  venueId: string
  /** The operating day it is on (TT-4). */
  day: string
  /** Read for one day's timetable only, for its filters (TT-6, TT-7). */
  collections?: { id: string, name: string }[]
  access?: { id: string, label: string }[]
  lineUp?: string[]
  getIn?: GetIn | null
  /** Minutes from the operating day's midnight, past 1,440 after midnight (TT-4); for drawing the grid. */
  from?: number
  until?: number
}

export interface FestivalHome {
  id: string
  map: FestivalMap | null
  slug: string
  name: string
  startsOn: string
  endsOn: string
  info: string | null
  state: FestivalState
  running: boolean
  over: boolean
  /** Shown to holders of the preview ability before the festival is announced (TT-1). */
  preview: boolean
  /** PL-3: the time to allow between two venues, in milliseconds. */
  travelMs: number
  days: FestivalDay[]
  /** The day the timetable opens on (FE-02): today while running, else the first still to come. */
  opensOn: string | null
  columns: TimetableColumn[]
  wording: Record<string, string> | null
  timeZone: string
}

/** TT-5: a timed performance is on from its doors (or start) to its end; a drop-in one while open. */
export function isOnNow(e: Pick<TimetableEntry, 'startsAt' | 'endsAt' | 'doorsAt' | 'dropIn' | 'cancelled'>, at: number): boolean {
  if (e.cancelled) return false
  const from = e.dropIn ? e.startsAt : (e.doorsAt ?? e.startsAt)
  return from <= at && at < e.endsAt
}

/** TT-5: what starts after now and within the window, the edge included. */
export function isNext(e: Pick<TimetableEntry, 'startsAt' | 'cancelled'>, at: number, windowMs: number): boolean {
  return !e.cancelled && e.startsAt > at && e.startsAt <= at + windowMs
}

export interface NowAndNext { column: TimetableColumn, now: TimetableEntry[], next: TimetableEntry[] }

/** Each column's now and next, in column order; a column with neither is left out. */
export function nowAndNext(columns: readonly TimetableColumn[], entries: readonly TimetableEntry[], at: number, windowMs: number): NowAndNext[] {
  return columns.map(column => ({
    column,
    now: entries.filter(e => e.column === column.id && isOnNow(e, at)),
    next: entries.filter(e => e.column === column.id && !isOnNow(e, at) && isNext(e, at, windowMs)).sort((a, b) => a.startsAt - b.startsAt),
  })).filter(c => c.now.length || c.next.length)
}

/** The day a festival's home opens on: today while running, else the first day still to come, else the first. */
export function openingDay(days: readonly FestivalDay[], today: string): string | null {
  return days.find(d => d.operatingDay >= today)?.operatingDay ?? days[0]?.operatingDay ?? null
}

/** TT-3: timed blocks overlapping in one column sit side by side; each gets a lane and the column's lane count. */
export function lanesOf(entries: readonly Pick<TimetableEntry, 'id' | 'startsAt' | 'endsAt'>[]): { lane: Map<string, number>, count: number } {
  const ends: number[] = []
  const lane = new Map<string, number>()
  for (const e of [...entries].sort((a, b) => a.startsAt - b.startsAt)) {
    let free = ends.findIndex(end => end <= e.startsAt)
    if (free === -1) free = ends.push(e.endsAt) - 1
    else ends[free] = e.endsAt
    lane.set(e.id, free)
  }
  return { lane, count: Math.max(1, ends.length) }
}
