// To availability.group (Availability part 5, agreed 23 November 2026): each live body is a group of its
// post holders today, planned for by them. Written without Availability's types: Governance only uses it.
import { sql } from 'drizzle-orm'
import { today } from '#kit'
import { listBodies } from '../../bodies'
import { holdsOffice } from '../../office'
import { LAST_DAY } from '../../terms'

const PREFIX = 'governance.body:'
const bodyId = (groupId: string) => groupId.startsWith(PREFIX) ? groupId.slice(PREFIX.length) : ''

async function bodiesHeld(accountId: string): Promise<{ id: string, label: string }[]> {
  const out = []
  for (const body of await listBodies()) if (!body.archived && await holdsOffice(accountId, { body: body.id })) out.push({ id: `${PREFIX}${body.id}`, label: body.name })
  return out
}

export default {
  prefix: PREFIX,
  list: bodiesHeld,
  // A merged holder is their survivor, as every group's members are.
  members: async (groupId: string) => sql`SELECT DISTINCT coalesce((SELECT a.merged_into_id FROM core_accounts a WHERE a.id = t.account_id), t.account_id) AS id
    FROM governance_terms t LEFT JOIN governance_term_ends e ON e.term_id = t.id JOIN governance_posts p ON p.id = t.post_id
    JOIN governance_bodies b ON b.id = p.body_id AND b.archived_at IS NULL
    WHERE p.body_id = ${bodyId(groupId)} AND t.starts_on <= ${await today()} AND coalesce(${sql.raw(LAST_DAY)}, '9999-12-31') >= ${await today()}`,
  canPlan: async (viewerId: string, groupId: string) => (await bodiesHeld(viewerId)).some(b => b.id === groupId),
  groupsOf: async (accountId: string) => (await bodiesHeld(accountId)).map(b => ({ ...b, plannedBy: 'Its members' })),
}
