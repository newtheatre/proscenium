// Who a scheme's closing or archiving affects (MEM-02): the people holding it now, and the
// applications waiting on it, said before the change is confirmed and again after it.
import { all } from '#kit'
import { todayOrNull } from './memberships'

export interface Affected { holders: number, pending: number }

export async function schemeAffected(schemeId: string): Promise<Affected> {
  const day = await todayOrNull()
  const [affected] = await all<Affected>(
    `SELECT count(DISTINCT CASE WHEN m.state = 'active' AND (m.ends_on IS NULL OR m.ends_on >= ?2) THEN m.account_id END) AS holders,
            count(CASE WHEN m.state = 'pending' THEN 1 END) AS pending
       FROM membership_memberships m WHERE m.scheme_id = ?1`,
    schemeId, day ?? '9999-12-31',
  )
  return { holders: affected?.holders ?? 0, pending: affected?.pending ?? 0 }
}
