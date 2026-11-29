// The timetable's filters (TT-6, FE-14): any choice within a kind, every kind across kinds. They
// live in the address, so a filtered view can be shared; reading the address back gives the same view.
import { GET_IN } from './timetable'
import type { GetIn, TimetableEntry } from './timetable'

export const KINDS = ['timed', 'drop-in'] as const
/** Under 30 minutes, 30 to 60, over an hour. */
export const LENGTHS = ['short', 'medium', 'long'] as const
export type Length = typeof LENGTHS[number]

const SHORT = 30 // not-policy: the spec's length bands, in minutes
const LONG = 60 // not-policy: the spec's length bands, in minutes
const MINUTE = 60_000 // not-policy: milliseconds in a minute

export interface TimetableFilters {
  category: string[]
  collection: string[]
  column: string[]
  access: string[]
  getIn: GetIn[]
  kind: (typeof KINDS[number])[]
  length: Length[]
  /** Minutes from the operating day's midnight, as the grid counts them. */
  from: number | null
  until: number | null
  q: string
}

export const NO_FILTERS: TimetableFilters = { category: [], collection: [], column: [], access: [], getIn: [], kind: [], length: [], from: null, until: null, q: '' }

type Query = Record<string, unknown>
const list = (value: unknown): string[] => (Array.isArray(value) ? value : value === undefined || value === null ? [] : [value]).flatMap(v => String(v).split(',')).filter(Boolean)
const known = <T extends string>(values: readonly T[]) => (value: unknown): T[] => list(value).filter((v): v is T => (values as readonly string[]).includes(v))
const minutes = (value: unknown): number | null => {
  const n = Number(list(value)[0])
  return Number.isInteger(n) && n >= 0 ? n : null
}

export function filtersFromQuery(query: Query): TimetableFilters {
  return {
    category: list(query.category),
    collection: list(query.collection),
    column: list(query.column),
    access: list(query.access),
    getIn: known(GET_IN)(query.in),
    kind: known(KINDS)(query.kind),
    length: known(LENGTHS)(query.length),
    from: minutes(query.from),
    until: minutes(query.until),
    q: String(list(query.q)[0] ?? '').slice(0, 100), // not-policy: a search is a few words
  }
}

/** The address's query for these filters; an empty kind leaves its key out. */
export function filtersToQuery(f: TimetableFilters): Record<string, string | undefined> {
  const join = (v: readonly string[]) => v.length ? v.join(',') : undefined
  return {
    category: join(f.category),
    collection: join(f.collection),
    column: join(f.column),
    access: join(f.access),
    in: join(f.getIn),
    kind: join(f.kind),
    length: join(f.length),
    from: f.from === null ? undefined : String(f.from),
    until: f.until === null ? undefined : String(f.until),
    q: f.q.trim() || undefined,
  }
}

export const filterCount = (f: TimetableFilters) => [f.category, f.collection, f.column, f.access, f.getIn, f.kind, f.length].filter(v => v.length).length
  + (f.from !== null || f.until !== null ? 1 : 0) + (f.q.trim() ? 1 : 0)

export function lengthOf(e: Pick<TimetableEntry, 'startsAt' | 'endsAt'>): Length {
  const m = (e.endsAt - e.startsAt) / MINUTE
  return m < SHORT ? 'short' : m <= LONG ? 'medium' : 'long'
}

const anyOf = <T>(chosen: readonly T[], has: (v: T) => boolean) => !chosen.length || chosen.some(has)

/** A timed event starts within the range; a drop-in one is open at some point in it. */
function inRange(e: TimetableEntry, f: TimetableFilters): boolean {
  if (f.from === null && f.until === null) return true
  const from = f.from ?? 0
  const until = f.until ?? Number.POSITIVE_INFINITY
  const start = e.from ?? 0
  return e.dropIn ? start < until && (e.until ?? start) > from : start >= from && start < until
}

function searched(e: TimetableEntry, q: string): boolean {
  const words = q.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return true
  const text = [e.title, ...(e.lineUp ?? [])].join(' ').toLocaleLowerCase()
  return words.every(w => text.includes(w))
}

export function matches(e: TimetableEntry, f: TimetableFilters): boolean {
  return anyOf(f.category, c => e.category === c)
    && anyOf(f.collection, c => (e.collections ?? []).some(x => x.id === c))
    && anyOf(f.column, c => e.column === c)
    && anyOf(f.access, a => (e.access ?? []).some(x => x.id === a))
    && anyOf(f.getIn, g => e.getIn === g)
    && anyOf(f.kind, k => (k === 'drop-in') === e.dropIn)
    && anyOf(f.length, l => lengthOf(e) === l)
    && inRange(e, f)
    && searched(e, f.q)
}
