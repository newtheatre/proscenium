// C12 Sponsorship: its terms, its benefits checklist, its renewal, its money (FR-32) and its logo (FR-33).
import { getRouterParam } from 'nuxt/server'
import { can, defineRoute, isEnabled } from '#kit'
import { outsideAccounts, paymentsOf } from '#modules/payments'
import { requireSponsorship } from '../../../../sponsorships'
import { benefitsOf } from '../../../../sponsorship-benefits'
import { pictureOf } from '../../../../pictures'

export default defineRoute({
  ability: 'fundraising.sponsorship.view',
  record: event => ['fundraising.sponsorship', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { actor, record }) => {
  const canManage = (await can(actor, 'fundraising.sponsorship.manage', ['fundraising.sponsorship', record!.id])).allowed
  const byInvoice = await isEnabled('invoicing')
  const sponsorship = await requireSponsorship(record!.id)
  return {
    sponsorship,
    logo: await pictureOf(sponsorship.logoFileId),
    benefits: await benefitsOf(record!.id),
    canManage,
    byInvoice,
    payments: byInvoice ? [] : (await paymentsOf('fundraising', [record!.id])).payments,
    accounts: canManage && !byInvoice ? await outsideAccounts() : [],
  }
})
