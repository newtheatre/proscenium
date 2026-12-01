// Rule E4 (CO-17): the day after its last date, a confirmed engagement is completed, once its
// production's performances, its calls and its hire bookings have all ended. It then has a draft
// settlement to check, or is settled at once when its deal is `none`. One unit for the day's batch.
import { all, defineTask, first, newId, nowMs } from '#kit'
import type { Actor } from '#kit'
import { requireEngagement } from '../engagements'
import { bookingsEnded, hireSource } from '../hires'
import { prepareSettlement } from '../settlement-draft'

const SYSTEM: Actor = { kind: 'system' }
// A production that has not yet been performed (drafts only, as an accepted call entry's before publishing) has no last end, so it waits.
const ENDED = `(e.production_id IS NULL OR (SELECT p.last_ends_at FROM core_productions p WHERE p.id = e.production_id) < ?1)
  AND NOT EXISTS (SELECT 1 FROM core_performances f WHERE f.production_id = e.production_id AND f.state = 'draft' AND f.ends_at >= ?1)
  AND NOT EXISTS (SELECT 1 FROM companies_calls c WHERE c.engagement_id = e.id AND c.ends_at >= ?1)
  AND (e.production_id IS NOT NULL OR EXISTS (SELECT 1 FROM companies_calls c WHERE c.engagement_id = e.id)
    OR EXISTS (SELECT 1 FROM companies_hire_bookings h WHERE h.engagement_id = e.id))`

export default defineTask(async (unit) => {
  const at = nowMs()
  const due = await all<{ id: string }>(`SELECT e.id FROM companies_engagements e WHERE e.state = 'confirmed' AND ${ENDED}`, at)
  const source = await hireSource()
  for (const { id } of due) {
    if (!await bookingsEnded(id, source, at)) continue
    const engagement = await requireEngagement(id)
    const deal = await first<{ dealType: string }>('SELECT deal_type AS dealType FROM companies_agreements WHERE engagement_id = ? AND state = \'accepted\' ORDER BY version DESC LIMIT 1', id)
    const to = deal?.dealType === 'none' ? 'settled' : 'completed'
    unit.add({ sql: 'UPDATE companies_engagements SET state = ?, updated_at = ? WHERE id = ? AND state = \'confirmed\'', params: [to, at, id] }).expect(1)
    unit.add({
      sql: 'INSERT INTO companies_engagement_events (id, engagement_id, kind, from_state, to_state, actor_id, at, created_at) VALUES (?, ?, \'moved\', \'confirmed\', ?, NULL, ?, ?)',
      params: [newId('cpev'), id, to, at, at],
    })
    unit.audit({ action: 'state', record: ['companies.engagement', id], detail: { from: 'confirmed', to } })
    unit.announce('companies.engagement.changed', { engagementId: id, from: 'confirmed', to }, { record: ['companies.engagement', id] })
    if (deal && to === 'completed') await prepareSettlement(unit, SYSTEM, { ...engagement, state: 'completed' }, { depositKeptMinor: 0, adjustments: [] })
  }
})
