// Screen 28, Grant application: its details, the award, the payments received and the reports it owes.
import { getRouterParam } from 'nuxt/server'
import { can, defineRoute } from '#kit'
import { outsideAccounts, paymentsOf } from '#modules/payments'
import { requireGrant } from '../../../../grants'
import { reportsOf } from '../../../../grant-reports'
import { filesOf } from '../../../../grant-files'

export default defineRoute({
  ability: 'fundraising.grant.view',
  record: event => ['fundraising.grant', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { actor, record }) => {
  const grant = await requireGrant(record!.id)
  const canManage = (await can(actor, 'fundraising.grant.manage', ['fundraising.grant', grant.id])).allowed
  return {
    grant,
    reports: await reportsOf(grant.id),
    files: await filesOf(grant.id),
    payments: (await paymentsOf('fundraising', [grant.id])).payments,
    accounts: canManage && grant.state === 'awarded' ? await outsideAccounts() : [],
    canManage,
  }
})
