// Room use for Reports (REP-24): per space, the hours its room is open less closures, and the hours
// Confirmed bookings hold it, over any window, whole or by operating day or month. Figures only.
import { all, refuse } from '#kit'
import { instantOfLocal, localDateOf, localParts, previousDate } from '#kit/clock'
import { dayRule, operatingDayAt, operatingDayBounds } from '#modules/core'

export interface RoomUseQuery {
  spaceIds: string[]
  /** [from, to) in UTC milliseconds, of any length. */
  from: number
  to: number
  by?: 'day' | 'month'
}

export interface RoomUse {
  spaceId: string
  /** The operating day (YYYY-MM-DD) or month (YYYY-MM) with `by`; null for the whole window. */
  bucket: string | null
  /** Null when no room bookable stands for the space, so nobody books it. */
  openSeconds: number | null
  bookedSeconds: number
}

type Span = [number, number]
type DayRule = NonNullable<Awaited<ReturnType<typeof dayRule>>>

const MAX_SPACES = 30 // not-policy: the same fixed bound as occupancy's rule O3
const SECOND = 1000 // not-policy: milliseconds in a second
const WEEK_DAYS = 7 // not-policy: Sunday is weekday 7 in opening hours

/** Joins touching or overlapping spans, soonest first. */
function merged(spans: Span[]): Span[] {
  const out: Span[] = []
  for (const [a, b] of [...spans].sort((x, y) => x[0] - y[0])) {
    const last = out.at(-1)
    if (last && a <= last[1]) last[1] = Math.max(last[1], b)
    else out.push([a, b])
  }
  return out
}

/** The parts of `spans` outside `cuts`. */
function without(spans: Span[], cuts: Span[]): Span[] {
  let left = spans
  for (const [c0, c1] of cuts) left = left.flatMap(([a, b]): Span[] => [...(a < c0 ? [[a, Math.min(b, c0)] as Span] : []), ...(b > c1 ? [[Math.max(a, c1), b] as Span] : [])])
  return left
}

const overlap = (spans: Span[], [from, to]: Span): number =>
  spans.reduce((sum, [a, b]) => sum + Math.max(0, Math.min(b, to) - Math.max(a, from)), 0)

/** The buckets the window falls in, each clipped to it. */
function buckets(query: RoomUseQuery, rule: DayRule): { key: string | null, span: Span }[] {
  if (!query.by) return [{ key: null, span: [query.from, query.to] }]
  const out: { key: string, span: Span }[] = []
  for (let day = operatingDayAt(query.from, rule); ; day = previousDate(day, -1)) {
    const { start, end } = operatingDayBounds(day, rule)
    if (start >= query.to) break
    const key = query.by === 'day' ? day : day.slice(0, 7) // not-policy: YYYY-MM of a date
    const span: Span = [Math.max(start, query.from), Math.min(end, query.to)]
    const last = out.at(-1)
    if (last?.key === key) last.span[1] = span[1]
    else out.push({ key, span })
  }
  return out
}

/** A room's weekly hours laid over the window's calendar dates, in the theatre's zone. */
function openSpans(hours: { weekday: number, opens_at: string, closes_at: string }[], query: RoomUseQuery, zone: string): Span[] {
  const spans: Span[] = []
  const last = localDateOf(query.to, zone)
  for (let date = localDateOf(query.from, zone); date <= last; date = previousDate(date, -1)) {
    const noon = instantOfLocal(date, '12:00', zone)
    const weekday = localParts(noon, zone).weekday || WEEK_DAYS
    for (const h of hours.filter(r => r.weekday === weekday)) {
      const to = h.closes_at === '24:00' ? instantOfLocal(previousDate(date, -1), '00:00', zone) : instantOfLocal(date, h.closes_at, zone)
      spans.push([instantOfLocal(date, h.opens_at, zone), to])
    }
  }
  return spans
}

export async function roomUse(query: RoomUseQuery): Promise<RoomUse[]> {
  if (!(query.to > query.from)) refuse('spaces.room-use.window', 'The window must end after it starts.', { status: 422 })
  if (query.spaceIds.length > MAX_SPACES) refuse('spaces.room-use.too-many-spaces', `Ask for at most ${MAX_SPACES} spaces at a time.`, { status: 422 })
  const rule = await dayRule() ?? refuse('core.locale.time-zone-unset', 'The theatre\'s time zone has not been set yet.', { status: 409 })
  const ids = JSON.stringify(query.spaceIds)
  const rooms = await all<{ id: string, space_id: string, always_open: number }>(`SELECT id, space_id, always_open FROM spaces_bookables
    WHERE kind = 'space' AND space_id IN (SELECT value FROM json_each(?)) ORDER BY state = 'archived', id`, ids)
  const roomOf = new Map<string, { id: string, always_open: number }>()
  for (const r of rooms) if (!roomOf.has(r.space_id)) roomOf.set(r.space_id, r)
  const roomIds = JSON.stringify([...roomOf.values()].map(r => r.id))
  const hours = await all<{ bookable_id: string, weekday: number, opens_at: string, closes_at: string }>('SELECT bookable_id, weekday, opens_at, closes_at FROM spaces_opening_hours WHERE bookable_id IN (SELECT value FROM json_each(?))', roomIds)
  const booked = await all<{ bookable_id: string, starts_at: number, ends_at: number }>(`SELECT bookable_id, starts_at, ends_at FROM spaces_bookings
    WHERE bookable_id IN (SELECT value FROM json_each(?1)) AND state IN ('confirmed', 'completed') AND starts_at < ?3 AND ends_at > ?2`, roomIds, query.from, query.to)
  // A closure reaches a space when it is the whole theatre's, its venue's, or the space's own.
  const closed = await all<{ space_id: string, starts_at: number, ends_at: number }>(`SELECT s.id AS space_id, c.starts_at, c.ends_at
    FROM core_closures c JOIN core_spaces s ON s.id IN (SELECT value FROM json_each(?1))
    WHERE c.starts_at < ?3 AND c.ends_at > ?2 AND (c.venue_id IS NULL OR (c.space_id IS NULL AND c.venue_id = s.venue_id) OR c.space_id = s.id)`, ids, query.from, query.to)
  const parts = buckets(query, rule)
  return query.spaceIds.flatMap((spaceId) => {
    const room = roomOf.get(spaceId)
    const window: Span = [query.from, query.to]
    const open = room && without(merged(room.always_open ? [window] : openSpans(hours.filter(h => h.bookable_id === room.id), query, rule.timeZone)), merged(closed.filter(c => c.space_id === spaceId).map(c => [c.starts_at, c.ends_at])))
    const held = merged(booked.filter(b => b.bookable_id === room?.id).map(b => [b.starts_at, b.ends_at]))
    return parts.map(({ key, span }) => ({
      spaceId,
      bucket: key,
      openSeconds: open ? Math.round(overlap(open, span) / SECOND) : null,
      bookedSeconds: Math.round(overlap(held, span) / SECOND),
    }))
  })
}
