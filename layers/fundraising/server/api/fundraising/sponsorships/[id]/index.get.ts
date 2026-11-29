// C12 Sponsorship: its terms, its benefits checklist and its renewal.
import { getRouterParam } from 'h3'
import { can, defineRoute } from '#kit'
import { requireSponsorship } from '../../../../sponsorships'
import { benefitsOf } from '../../../../sponsorship-benefits'

export default defineRoute({
  ability: 'fundraising.sponsorship.view',
  record: event => ['fundraising.sponsorship', getRouterParam(event, 'id')],
  rateLimit: 'default',
}, async (_event, { actor, record }) => ({
  sponsorship: await requireSponsorship(record!.id),
  benefits: await benefitsOf(record!.id),
  canManage: (await can(actor, 'fundraising.sponsorship.manage', ['fundraising.sponsorship', record!.id])).allowed,
}))
