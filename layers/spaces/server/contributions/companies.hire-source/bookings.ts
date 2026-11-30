// CO-14: Spaces' bookings as the rooms a hire is for. Companies keeps which hire a booking is for and
// reads its times and state here, so a booking moved or cancelled in Spaces shows on the hire at once.
import { all, can, first, nowMs } from '#kit'
import type { Actor } from '#kit'

interface Row { bookingId: string, spaceId: string | null, place: string, title: string, startsAt: number, endsAt: number, state: string }

const LIMIT = 20 // not-policy: the point's short list
const PAGE = 100 // not-policy: rows read to find twenty a scoped grant covers
const SELECT = `SELECT b.id AS bookingId, k.space_id AS spaceId, coalesce(s.name, k.name, '') AS place, b.title, b.starts_at AS startsAt, b.ends_at AS endsAt, b.state
  FROM spaces_bookings b JOIN spaces_bookables k ON k.id = b.bookable_id LEFT JOIN core_spaces s ON s.id = k.space_id`

export default {
  bookings: (ids: string[]) => ids.length
    ? all<Row>(`${SELECT} WHERE b.id IN (SELECT value FROM json_each(?)) ORDER BY b.starts_at, b.id`, JSON.stringify(ids))
    : Promise.resolve([]),
  async linkable(text: string, actor: Actor) {
    const like = text.trim().replace(/[%_]/g, '')
    const rows = await all<Row>(`${SELECT} WHERE b.state IN ('requested', 'confirmed') AND b.ends_at > ?1
      AND (b.title LIKE '%' || ?2 || '%' OR coalesce(s.name, k.name, '') LIKE '%' || ?2 || '%') ORDER BY b.starts_at, b.id LIMIT ${PAGE}`, nowMs(), like)
    // booking.manage may be granted on some rooms only, so the twenty are counted after the check.
    const out: Row[] = []
    for (const r of rows) {
      if (out.length === LIMIT) break
      if ((await can(actor, 'spaces.booking.manage', ['spaces.booking', r.bookingId])).allowed) out.push(r)
    }
    return out
  },
  async mayLink(bookingId: string, actor: Actor) {
    const live = await first('SELECT 1 FROM spaces_bookings WHERE id = ? AND state IN (\'requested\', \'confirmed\') AND ends_at > ?', bookingId, nowMs())
    return !!live && (await can(actor, 'spaces.booking.manage', ['spaces.booking', bookingId])).allowed
  },
}
