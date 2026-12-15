// RH-15 for the planner: Occupancy's answer for the week's rooms, the schedule's default room and those
// its calls use, without the production's own call bookings, which the board already shows.
import { sql } from 'drizzle-orm'
import { useDb, type Actor } from '#kit'
import { previousDate } from '#kit/clock'
import { dayBounds, placeOf } from '#modules/core'
import { occupancy } from '#modules/occupancy'
import { getSchedule } from './schedules'
import type { RoomUse, RoomUsesWeek } from '../shared/room-uses'

const WEEK = 7 // not-policy: the days of a week
const MAX_ROOMS = 30 // not-policy: Occupancy's limit of spaces in one ask (rule O3)

interface RoomRow { id: string, space_id: string, space_name: string, venue_name: string }

/** The seven operating days from `first`, each with the other uses of the production's rooms. */
export async function roomUsesFor(viewer: Actor, productionId: string, first: string): Promise<RoomUsesWeek> {
  const days = Array.from({ length: WEEK }, (_, i) => previousDate(first, -i))
  const from = (await dayBounds(days[0]!)).start
  const to = (await dayBounds(days.at(-1)!)).end
  const schedule = await getSchedule(productionId)
  const db = useDb()
  const rooms = await db.all<RoomRow>(sql`SELECT k.id, k.space_id, s.name AS space_name, v.name AS venue_name
    FROM spaces_bookables k JOIN core_spaces s ON s.id = k.space_id JOIN core_venues v ON v.id = s.venue_id
    WHERE k.id = ${schedule?.defaultBookableId ?? null} OR k.id IN (SELECT bookable_id FROM rehearsals_calls
      WHERE production_id = ${productionId} AND state != 'cancelled' AND starts_at < ${to} AND ends_at > ${from})
    ORDER BY s.name, k.id LIMIT ${MAX_ROOMS}`)
  if (!rooms.length) return { days: days.map(day => ({ day, uses: [] })) }
  const own = new Set((await db.all<{ id: string }>(sql`SELECT id FROM spaces_bookings WHERE origin_type = 'rehearsals.call'
    AND origin_id IN (SELECT id FROM rehearsals_calls WHERE production_id = ${productionId}) AND starts_at < ${to} AND ends_at > ${from}`)).map(r => r.id))
  const bySpace = new Map(rooms.map(r => [r.space_id, r]))
  const uses: (RoomUse & { day: string, lastDay: string })[] = []
  for (const { spaceId, items } of await occupancy({ spaceIds: [...bySpace.keys()], from, to }, viewer)) {
    const r = bySpace.get(spaceId)!
    for (const item of items) {
      if (item.record.type === 'spaces.booking' && own.has(item.record.id)) continue
      uses.push({ bookableId: r.id, room: placeOf(r.space_name, r.venue_name), kind: item.kind, from: item.from, to: item.to, label: item.label, day: item.day, lastDay: item.lastDay })
    }
  }
  uses.sort((a, b) => a.from - b.from || a.room.localeCompare(b.room))
  return { days: days.map(day => ({ day, uses: uses.filter(u => u.day <= day && day <= u.lastDay).map(({ day: _, lastDay: __, ...use }) => use) })) }
}
