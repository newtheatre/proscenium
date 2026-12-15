// V4 (C-70): a person's own published calls for their one calendar feed, at their own times, titled by
// production and call kind only, never notes or other people's names; a cancelled call shows cancelled.
import { all } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import type { CalendarFeed } from '#modules/core'

interface Row { id: string, state: string, starts_at: number, ends_at: number, from_at: number | null, until_at: number | null, updated_at: number, production: string, kind: string, venue: string | null, space: string | null, room: string | null, place: string | null }

const SELECT = `SELECT c.id, c.state, c.starts_at, c.ends_at, p.from_at, p.until_at, max(c.updated_at, p.updated_at) AS updated_at, pr.title AS production, t.label AS kind, v.name AS venue, s.name AS space, k.name AS room, c.place
  FROM rehearsals_call_people p JOIN rehearsals_calls c ON c.id = p.call_id JOIN core_productions pr ON pr.id = c.production_id JOIN core_terms t ON t.id = c.kind_term_id
  LEFT JOIN spaces_bookables k ON k.id = c.bookable_id LEFT JOIN core_spaces s ON s.id = k.space_id LEFT JOIN core_venues v ON v.id = s.venue_id`

export default {
  async events(accountId, from, to) {
    const rows = await all<Row>(`${SELECT} WHERE p.account_id IN (${accountScopeSql('?1')}) AND c.state IN ('published', 'cancelled', 'done') AND c.starts_at < ?2 AND c.ends_at > ?3 ORDER BY c.starts_at, c.id`, accountId, to, from) // not-policy: numbered parameters
    return rows.map(r => ({
      key: r.id,
      startsAt: r.from_at ?? r.starts_at,
      endsAt: r.until_at ?? r.ends_at,
      title: `${r.production}: ${r.kind}`,
      location: [r.space, r.venue].filter(Boolean).join(', ') || r.room || r.place || undefined,
      status: r.state === 'cancelled' ? 'cancelled' as const : 'confirmed' as const,
      updatedAt: r.updated_at,
    }))
  },
} satisfies CalendarFeed
