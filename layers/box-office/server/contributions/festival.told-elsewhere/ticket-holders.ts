// The planners Box office tells itself of a change (BO-74): those holding live tickets for the
// performance, whom its own change notice reaches (change.ts), so Festival does not tell them again.
import { all } from '#kit'

export default {
  async accountsAlreadyTold(performanceId: string, accountIds: readonly string[]) {
    if (!accountIds.length) return []
    const rows = await all<{ id: string }>(`SELECT DISTINCT a.value AS id FROM json_each(?2) a
      JOIN core_accounts c ON c.id = a.value
      WHERE EXISTS (SELECT 1 FROM box_office_orders o JOIN box_office_order_lines l ON l.order_id = o.id
        WHERE l.performance_id = ?1 AND l.kind = 'ticket' AND l.state = 'live' AND o.state IN ('reserved', 'confirmed')
          AND o.account_id IN (SELECT id FROM core_accounts WHERE coalesce(merged_into_id, id) = coalesce(c.merged_into_id, c.id)))`, performanceId, JSON.stringify(accountIds))
    return rows.map(r => r.id)
  },
}
