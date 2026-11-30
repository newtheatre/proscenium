// Room use for Reports (REP-24): the minutes each room is open less closures and the minutes Confirmed
// bookings hold it, from roomUse, by space, venue, operating day, month or committee year.
import { all, committeeYearKey, useSetting, type Breakdown, type MeasureQuery, type MeasureRow } from '#kit'
import { dayRule, operatingDayBounds } from '#modules/core'
import { roomUse, type RoomUse } from './room-use'

export const ROOM_KEYS: Breakdown[] = ['space', 'venue', 'day', 'month', 'committee-year']
export const ROOM_FILTERS: Breakdown[] = ['space', 'venue']
const PER_CALL = 30 // not-policy: roomUse's own bound on spaces a call
const MINUTE = 60 // not-policy: seconds in a minute

type Answer = Promise<{ rows: MeasureRow[] } | 'unsupported'>
interface Room { id: string, venue_id: string }

/** The spaces with a room, inside a space or venue scope and the filter; null for any other scope. */
async function roomsAsked(query: MeasureQuery): Promise<Room[] | null> {
  const [kind, id] = Object.entries(query.scope ?? {})[0] ?? []
  if (kind && kind !== 'space' && kind !== 'venue') return null
  const narrow = (key: string | undefined, values: string[]) => key === 'space' ? { sql: ' AND s.id IN (SELECT value FROM json_each(?))', values } : key === 'venue' ? { sql: ' AND s.venue_id IN (SELECT value FROM json_each(?))', values } : null
  const parts = [narrow(kind, id ? [id] : []), narrow(query.filter?.key, query.filter?.values ?? [])].filter(p => !!p)
  return all<Room>(`SELECT s.id, s.venue_id FROM core_spaces s
    WHERE EXISTS (SELECT 1 FROM spaces_bookables b WHERE b.kind = 'space' AND b.space_id = s.id)${parts.map(p => p.sql).join('')}
    ORDER BY s.id`, ...parts.map(p => JSON.stringify(p.values)))
}

async function usesOf(rooms: Room[], query: MeasureQuery): Promise<RoomUse[] | null> {
  const rule = await dayRule()
  if (!rule) return null
  const by = query.by.includes('day') || query.by.includes('committee-year') ? 'day' : query.by.includes('month') ? 'month' : undefined
  const window = { from: operatingDayBounds(query.from, rule).start, to: operatingDayBounds(query.to, rule).end, by } as const
  const out: RoomUse[] = []
  for (let i = 0; i < rooms.length; i += PER_CALL) out.push(...await roomUse({ ...window, spaceIds: rooms.slice(i, i + PER_CALL).map(r => r.id) }))
  return out
}

/** Minutes open (rooms nobody books are left out) or minutes booked, added up by the asked keys. */
export async function roomMinutes(query: MeasureQuery, which: 'open' | 'booked'): Answer {
  const rooms = await roomsAsked(query)
  if (!rooms) return 'unsupported'
  const yearEnd = await useSetting('core.organisation.year-end') as string | null
  if (query.by.includes('committee-year') && !yearEnd) return 'unsupported'
  const uses = rooms.length ? await usesOf(rooms, query) : []
  if (!uses) return 'unsupported'
  const venueOf = new Map(rooms.map(r => [r.id, r.venue_id]))
  const keyOf: Record<string, (u: RoomUse) => string> = {
    'space': u => u.spaceId,
    'venue': u => venueOf.get(u.spaceId)!,
    'day': u => u.bucket!,
    'month': u => u.bucket!.slice(0, 7), // not-policy: YYYY-MM of a day or month bucket
    'committee-year': u => committeeYearKey(u.bucket!, yearEnd!),
  }
  const totals = new Map<string, MeasureRow>()
  for (const use of uses) {
    const seconds = which === 'open' ? use.openSeconds : use.bookedSeconds
    if (seconds === null) continue
    const keys = Object.fromEntries(query.by.map(k => [k, keyOf[k]!(use)]))
    const id = JSON.stringify(keys)
    const row = totals.get(id) ?? { keys, value: 0 }
    row.value += seconds
    totals.set(id, row)
  }
  const rows = [...totals.values()].map(r => ({ ...r, value: Math.round(r.value / MINUTE) }))
  return { rows: rows.length || query.by.length ? rows : [{ keys: {}, value: 0 }] }
}
