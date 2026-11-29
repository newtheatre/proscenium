// Starred festival events still to come, on My account's Upcoming card, labelled "In your plan".
import { all, nowMs } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import type { UpcomingSource } from '#modules/core'

export default {
  async items(actor, limit) {
    if (!actor.accountId) return []
    const rows = await all<{ id: string, startsAt: number, title: string, slug: string }>(
      `SELECT DISTINCT p.id, p.starts_at AS startsAt, pr.title, s.slug
         FROM festival_plan_entries e JOIN core_performances p ON p.id = e.performance_id JOIN core_productions pr ON pr.id = p.production_id
         JOIN festival_festivals f ON f.id = e.festival_id JOIN core_seasons s ON s.id = f.season_id
        WHERE e.account_id IN (${accountScopeSql('?1')}) AND f.state = 'announced' AND p.state = 'scheduled' AND p.starts_at >= ?2
        ORDER BY p.starts_at, p.id LIMIT ?3`,
      actor.accountId, nowMs(), limit)
    return rows.map(r => ({ id: r.id, at: r.startsAt, icon: 'i-lucide-star', title: r.title, label: 'festival.upcoming.in-plan', to: `/festival/${r.slug}/plan` }))
  },
} satisfies UpcomingSource
