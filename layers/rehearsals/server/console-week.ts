// Rehearsals this week (C2): every production's calls starting in seven local days, read-only, for the
// console; private notes and who is called stay in each production's planner.
import { sql } from 'drizzle-orm'
import { useDb } from '#kit'
import { previousDate } from '#kit/clock'
import { placeOf } from '#modules/core'
import { boundsOf } from './sheets'
import type { CallState, RoomState } from '../shared/states'
import type { WeekCall } from '../shared/week'

interface Row { id: string, production_id: string, production: string, slug: string, kind: string, title: string | null, starts_at: number, ends_at: number, space: string | null, venue: string | null, room: string | null, place: string | null, room_state: RoomState, state: CallState }

export async function callsInWeek(from: string): Promise<WeekCall[]> {
  const { from: start, to: end } = await boundsOf({ coversFrom: from, coversTo: previousDate(from, -6) }) // not-policy: the last of seven days
  const rows = await useDb().all<Row>(sql`SELECT c.id, c.production_id, pr.title AS production, pr.slug, t.label AS kind, c.title, c.starts_at, c.ends_at,
      s.name AS space, v.name AS venue, k.name AS room, c.place, c.room_state, c.state
    FROM rehearsals_calls c JOIN core_productions pr ON pr.id = c.production_id JOIN core_terms t ON t.id = c.kind_term_id
      LEFT JOIN spaces_bookables k ON k.id = c.bookable_id LEFT JOIN core_spaces s ON s.id = k.space_id LEFT JOIN core_venues v ON v.id = s.venue_id
    WHERE c.starts_at >= ${start} AND c.starts_at < ${end} ORDER BY c.starts_at, c.id`)
  return rows.map(r => ({
    id: r.id, productionId: r.production_id, production: r.production, slug: r.slug, kind: r.kind, title: r.title, startsAt: r.starts_at, endsAt: r.ends_at,
    place: r.space && r.venue ? placeOf(r.space, r.venue) : r.room ?? r.place ?? '', roomState: r.room_state, state: r.state,
  }))
}
