// My starred festival events in my one calendar feed (C-70, PL-7): public titles and places only,
// cancelled ones as cancelled, drop-in ones shown free.
import { all } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import type { CalendarFeed } from '#modules/core'

interface Row { id: string, startsAt: number, endsAt: number, title: string, space: string, venue: string, state: string, dropIn: number }

export default {
  async events(accountId, from, to) {
    const rows = await all<Row>(`SELECT DISTINCT p.id, p.starts_at AS startsAt, p.ends_at AS endsAt, pr.title, s.name AS space, v.name AS venue, p.state,
        p.shape = 'drop-in' AS dropIn
      FROM festival_plan_entries e JOIN core_performances p ON p.id = e.performance_id JOIN core_productions pr ON pr.id = p.production_id
        JOIN core_spaces s ON s.id = p.space_id JOIN core_venues v ON v.id = p.venue_id JOIN festival_festivals f ON f.id = e.festival_id
      WHERE e.account_id IN (${accountScopeSql('?1')}) AND f.state = 'announced' AND p.state IN ('scheduled', 'completed', 'cancelled')
        AND p.starts_at < ?2 AND p.ends_at > ?3
      ORDER BY p.starts_at, p.id`, accountId, to, from)
    return rows.map(r => ({
      key: r.id,
      startsAt: r.startsAt,
      endsAt: r.endsAt,
      title: r.title,
      location: r.space === r.venue ? r.venue : `${r.space}, ${r.venue}`,
      status: r.state === 'cancelled' ? 'cancelled' as const : 'confirmed' as const,
      transparent: !!r.dropIn,
    }))
  },
} satisfies CalendarFeed
