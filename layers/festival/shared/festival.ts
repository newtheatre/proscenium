// What the festival screens and the server share (spec part 2): a festival's states, how its
// timetable opens, and the bounds the data model puts on its words, days and columns.
export const FESTIVAL_STATES = ['draft', 'announced', 'archived'] as const
export type FestivalState = typeof FESTIVAL_STATES[number]
export const OPENS = ['manual', 'with-plan', 'at-time'] as const
export type Opens = typeof OPENS[number]

/** How core's image upload words a refused or slow check, for works' images and the map. */
export const FESTIVAL_IMAGE_WORDS = { refused: 'festival.works.image-refused', slow: 'festival.works.image-slow' }

export const LIMITS = {
  word: 30, // not-policy: the data model's bound on a festival's words
  info: 5000, // not-policy: the data model's bound on visitor information
  travel: 60, // not-policy: the data model's bound on travel minutes
  planMax: 1000, // not-policy: the ceiling of festival.plan.max-entries
  dayLabel: 40, // not-policy: the data model's bound on a day's label
  dayNote: 200, // not-policy: the data model's bound on a day's note
  shortLabel: 20, // not-policy: the data model's bound on a column's short label
  gridUntil: 1680, // not-policy: minutes from midnight to the 04:00 rollover of the next day
  dayMinutes: 1440, // not-policy: minutes in a day
  noteBody: 2000, // not-policy: the data model's bound on a day note
  days: 120, // not-policy: a sane bound on the days one write may set
  columns: 60, // not-policy: a sane bound on the columns one write may set
  workTitle: 120, // not-policy: the data model's bound on a work's title and artist
  workMedium: 120, // not-policy: the data model's bound on a work's medium and image credit
  workDimensions: 60, // not-policy: the data model's bound on a work's dimensions
  workDescription: 1000, // not-policy: the data model's bound on a work's description
  altText: 300, // not-policy: core's bound on a file's description
  workLocation: 40, // not-policy: the data model's bound on a work's location
  works: 500, // not-policy: a sane bound on the works one exhibition may order at once
  yearFrom: 1000, // not-policy: the data model's earliest year for a work
  yearTo: 9999, // not-policy: the data model's latest year for a work
  email: 254, // not-policy: the longest email address
  fileId: 64, // not-policy: the longest file id a request may name
} as const

export interface FestivalDay { operatingDay: string, label: string | null, gridFrom: number | null, gridUntil: number | null, note: string | null }

export interface FestivalColumn { spaceId: string, spaceName: string, venueName: string, shortLabel: string | null, colour: string | null, sort: number, shown: boolean, saved: boolean, performances: number, /** Its marker is too faint on the page. */ faint: boolean }

export interface FestivalSeason { id: string, slug: string, name: string, startsOn: string, endsOn: string, state: 'draft' | 'published' | 'archived' }

export interface FestivalDetails {
  opens: Opens
  opensAt: number | null
  wordEvent: string | null
  wordEvents: string | null
  wordFestival: string | null
  info: string | null
  travelMinutes: number | null
}

/** The festival map: one described image (part 3). */
export interface FestivalMap { id: string, url: string, altText: string | null }

export interface FestivalView extends FestivalDetails {
  id: string
  map: FestivalMap | null
  state: FestivalState
  announcedAt: number | null
  season: FestivalSeason
  days: FestivalDay[]
  columns: FestivalColumn[]
  /** Worked out from the days, never stored (part 3). */
  running: boolean
  over: boolean
  started: boolean
  defaults: { event: string, events: string, festival: string }
  may: { manage: boolean, sheets: boolean, attendance: boolean }
}

export interface FestivalListItem { season: FestivalSeason, festival: { id: string, state: FestivalState, days: number, firstDay: string | null, lastDay: string | null } | null, mayCreate: boolean, /** Sheets only: opens the sheets rather than the festival. */ sheetsOnly: boolean }

/** Whether a festival is running, over or begun, from its days in order and today's operating day (part 3). */
export function timing(days: readonly FestivalDay[], on: string): { running: boolean, over: boolean, started: boolean } {
  const first = days[0]?.operatingDay
  const last = days.at(-1)?.operatingDay
  return { running: days.some(d => d.operatingDay === on), over: !!last && last < on, started: !!first && first <= on }
}

const HOUR = 60 // not-policy: minutes in an hour

/** A grid bound in minutes after midnight as HH:mm; past midnight reads as the clock does (TT-4). */
export function clockOf(minutes: number | null): string {
  if (minutes === null) return ''
  const m = minutes % LIMITS.dayMinutes
  return `${String(Math.floor(m / HOUR)).padStart(2, '0')}:${String(m % HOUR).padStart(2, '0')}`
}

/** HH:mm to minutes; a foot of the grid at or before its top is after midnight. */
export function minutesOf(clock: string, after: number | null = null): number | null {
  const m = /^(\d{2}):(\d{2})$/.exec(clock)
  if (!m) return null
  const minutes = Number(m[1]) * HOUR + Number(m[2])
  return after !== null && minutes <= after ? minutes + LIMITS.dayMinutes : minutes
}

/** Every date from one to another, both included: a season's dates, from which its festival days are chosen. */
export function datesFrom(from: string, to: string): string[] {
  const out: string[] = []
  for (let at = Date.parse(`${from}T12:00:00Z`); out.length < LIMITS.days; at += LIMITS.dayMinutes * HOUR * 1000) { // not-policy: milliseconds in a day
    const date = new Date(at).toISOString().slice(0, 10) // not-policy: YYYY-MM-DD
    if (date > to) break
    out.push(date)
  }
  return out
}
