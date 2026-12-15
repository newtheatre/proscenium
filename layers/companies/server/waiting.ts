// What an engagement waits on staff or its company for (part 5): a query to answer, a settlement to approve
// or prepare, guest names due within companies.guests.remind-before, or terms sent and unanswered.
import { all, nowMs, useSetting } from '#kit'
import type { Waiting } from '../shared/views'

const SECOND = 1000 // not-policy: a duration setting is in seconds

const WAITING = `CASE
    WHEN s.state = 'queried' THEN 'query'
    WHEN s.state = 'agreed' THEN 'approve'
    WHEN e.state = 'completed' AND (s.state IS NULL OR s.state = 'draft') THEN 'settle'
    WHEN EXISTS (SELECT 1 FROM companies_allocations l WHERE l.engagement_id = e.id AND l.state = 'open' AND l.named < l.places AND l.names_due_at > ?1 AND l.names_due_at <= ?2) THEN 'guests'
    WHEN EXISTS (SELECT 1 FROM companies_agreements g WHERE g.engagement_id = e.id AND g.state = 'sent') THEN 'agreement'
  END`

/** Every live engagement waiting on something, by id. */
export async function waitingByEngagement(): Promise<Map<string, Waiting>> {
  const at = nowMs()
  const ahead = (await useSetting('companies.guests.remind-before') as number) * SECOND
  const rows = await all<{ id: string, waiting: Waiting }>(`SELECT e.id, ${WAITING} AS waiting
    FROM companies_engagements e LEFT JOIN companies_settlements s ON s.engagement_id = e.id AND s.state NOT IN ('superseded', 'void')
    WHERE e.state NOT IN ('enquiry', 'settled', 'cancelled')`, at, at + ahead)
  return new Map(rows.filter(r => r.waiting).map(r => [r.id, r.waiting]))
}

/** How many engagements wait on anything (the console card "Waiting on companies", part 5). */
export async function countWaiting(): Promise<number> {
  return (await waitingByEngagement()).size
}
