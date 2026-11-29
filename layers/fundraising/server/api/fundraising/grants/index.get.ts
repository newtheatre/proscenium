// Screen 27, Grants: every application, open ones first, with the deadlines coming up and the reports
// awards still owe at the top (FR-49, FR-51). Staff only (GR7).
import { can, defineRoute } from '#kit'
import { listGrants } from '../../../grants'
import { reportsDue } from '../../../grant-reports'

export default defineRoute({ ability: 'fundraising.grant.view', rateLimit: 'default' }, async (_event, { actor }) => ({
  grants: await listGrants(),
  reportsDue: await reportsDue(),
  canManage: (await can(actor, 'fundraising.grant.manage')).allowed,
}))
