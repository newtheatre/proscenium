// Rule E4 (CO-17): once its performances, calls and hire bookings have ended, a confirmed engagement
// gets a draft settlement, or is settled at once (deal `none` or no accepted agreement). One unit each.
import { all, defineTask, first, inOwnUnits, nowMs } from '#kit'
import type { Actor, UnitView } from '#kit'
import { requireEngagement } from '../engagements'
import { history } from '../history'
import { bookingsEnded, hireSource } from '../hires'
import { prepareSettlement } from '../settlement-draft'

const SYSTEM: Actor = { kind: 'system' }
// A production that has not yet been performed (drafts only, as an accepted call entry's before publishing) has no last end, so it waits.
const ENDED = `(e.production_id IS NULL OR (SELECT p.last_ends_at FROM core_productions p WHERE p.id = e.production_id) < ?1)
  AND NOT EXISTS (SELECT 1 FROM core_performances f WHERE f.production_id = e.production_id AND f.state = 'draft' AND f.ends_at >= ?1)
  AND NOT EXISTS (SELECT 1 FROM companies_calls c WHERE c.engagement_id = e.id AND c.ends_at >= ?1)
  AND (e.production_id IS NOT NULL OR EXISTS (SELECT 1 FROM companies_calls c WHERE c.engagement_id = e.id)
    OR EXISTS (SELECT 1 FROM companies_hire_bookings h WHERE h.engagement_id = e.id))`

async function complete(unit: UnitView, id: string, at: number): Promise<void> {
  const engagement = await requireEngagement(id)
  const deal = await first<{ dealType: string }>('SELECT deal_type AS dealType FROM companies_agreements WHERE engagement_id = ? AND state = \'accepted\' ORDER BY version DESC LIMIT 1', id)
  const to = !deal || deal.dealType === 'none' ? 'settled' : 'completed'
  unit.add({ sql: 'UPDATE companies_engagements SET state = ?, updated_at = ? WHERE id = ? AND state = \'confirmed\'', params: [to, at, id] }).expect(1)
  history(unit, null, { engagementId: id, kind: 'moved', from: 'confirmed', to, at })
  unit.audit({ action: 'state', record: ['companies.engagement', id], detail: { from: 'confirmed', to } })
  unit.announce('companies.engagement.changed', { engagementId: id, from: 'confirmed', to }, { record: ['companies.engagement', id] })
  if (to === 'completed') await prepareSettlement(unit, SYSTEM, { ...engagement, state: 'completed' }, { depositKeptMinor: 0, adjustments: [] })
}

// Each engagement in a unit of its own, so one that cannot settle leaves the others to complete.
export default defineTask(async () => {
  const at = nowMs()
  const due = await all<{ id: string }>(`SELECT e.id FROM companies_engagements e WHERE e.state = 'confirmed' AND ${ENDED}`, at)
  const source = await hireSource()
  const ended: string[] = []
  for (const { id } of due) if (await bookingsEnded(id, source, at)) ended.push(id)
  await inOwnUnits(ended, (unit, id) => complete(unit, id, at), { event: 'companies.complete-failed', what: 'engagement' })
})
