// Part 4's retention, run by the daily task: a subject's consent records once their subscription has
// been over for consent.record-retention, and a finished campaign's recipients after recipient-retention.
import { sql } from 'drizzle-orm'
import { inAccountScope, nowMs, useDb, type UnitView } from '#kit'
import { retentionSeconds } from '#kit/retention'
import { campaignRecipients, consentRecords } from './db/schema'

const GROUPS = 80 // not-policy: a sweep's batch, within one unit
const CAMPAIGNS = 20 // not-policy: a sweep's batch of campaigns, each with many recipients

const before = async (table: unknown) => nowMs() - (await retentionSeconds(table))! * 1000 // not-policy: seconds to milliseconds

// A subject's records on a list whose newest (the withdrawal or expiry) is older than the cut, with no
// subscription still pending or running for them or their merge's survivor; the trigger refuses any row younger than a year.
const ENDED = (cut: number) => sql`SELECT r.list_id AS list_id, r.account_id AS account_id, r.email AS email
  FROM communications_consent_records r GROUP BY r.list_id, r.account_id, r.email
  HAVING max(r.created_at) < ${cut} AND NOT EXISTS (SELECT 1 FROM communications_subscriptions s
    WHERE s.list_id = r.list_id AND s.state IN ('pending', 'subscribed') AND (${inAccountScope('s.account_id', sql`r.account_id`)} OR s.email = r.email))
  LIMIT ${GROUPS}`

export async function sweepConsentRecords(unit: UnitView): Promise<void> {
  const cut = await before(consentRecords)
  const n = (await useDb().all<{ n: number }>(sql`SELECT count(*) AS n FROM (${ENDED(cut)})`))[0]?.n ?? 0
  if (!n) return
  unit.add(sql`DELETE FROM communications_consent_records WHERE id IN (SELECT r.id FROM communications_consent_records r
    JOIN (${ENDED(cut)}) g ON r.list_id = g.list_id AND r.account_id IS g.account_id AND r.email IS g.email)`)
  unit.audit({ action: 'delete', record: ['core.task', 'communications.purge-expired'], detail: { consentSubjects: n } })
}

export async function sweepRecipients(unit: UnitView): Promise<void> {
  const cut = await before(campaignRecipients)
  const due = await useDb().all<{ id: string }>(sql`SELECT c.id FROM communications_campaigns c WHERE c.state IN ('sent', 'cancelled')
    AND c.result IS NOT NULL AND c.finished_at < ${cut}
    AND EXISTS (SELECT 1 FROM communications_campaign_recipients p WHERE p.campaign_id = c.id) ORDER BY c.finished_at LIMIT ${CAMPAIGNS}`)
  if (!due.length) return
  unit.add(sql`DELETE FROM communications_campaign_recipients WHERE campaign_id IN (SELECT value FROM json_each(${JSON.stringify(due.map(c => c.id))}))`)
  unit.audit({ action: 'delete', record: ['core.task', 'communications.purge-expired'], detail: { recipientCampaigns: due.length } })
}
