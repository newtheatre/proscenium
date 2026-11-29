// C12 Sponsorship: its terms, its benefits checklist, its renewal and its money (FR-32).
import { getRouterParam } from 'h3'
import { can, defineRoute, isEnabled } from '#kit'
import { outsideAccounts, paymentsOf } from '#modules/payments'
import { requireSponsorship } from '../../../../sponsorships'
import { benefitsOf } from '../../../../sponsorship-benefits'

export default defineRoute({
  ability: 'fundraising.sponsorship.view',
  record: event => ['fundraising.sponsorship', getRouterParam(event, 'id')],
  rateLimit: 'default',
}, async (_event, { actor, record }) => {
  const canManage = (await can(actor, 'fundraising.sponsorship.manage', ['fundraising.sponsorship', record!.id])).allowed
  const byInvoice = await isEnabled('invoicing')
  return {
    sponsorship: await requireSponsorship(record!.id),
    benefits: await benefitsOf(record!.id),
    canManage,
    byInvoice,
    payments: byInvoice ? [] : (await paymentsOf('fundraising', [record!.id])).payments,
    accounts: canManage && !byInvoice ? await outsideAccounts() : [],
  }
})
