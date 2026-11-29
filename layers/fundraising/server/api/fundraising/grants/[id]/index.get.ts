// Screen 28, Grant application: its details, the award and the reports it owes.
import { getRouterParam } from 'h3'
import { can, defineRoute } from '#kit'
import { requireGrant } from '../../../../grants'
import { reportsOf } from '../../../../grant-reports'

export default defineRoute({
  ability: 'fundraising.grant.view',
  record: event => ['fundraising.grant', getRouterParam(event, 'id')],
  rateLimit: 'default',
}, async (_event, { actor, record }) => ({
  grant: await requireGrant(record!.id),
  reports: await reportsOf(record!.id),
  canManage: (await can(actor, 'fundraising.grant.manage', ['fundraising.grant', record!.id])).allowed,
}))
