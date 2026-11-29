// C11 Sponsorships: every sponsorship, current first, with its benefits delivered of due, and what
// needs doing: benefits overdue and terms ending soon with no renewal (FR-30, FR-31).
import { can, defineRoute } from '#kit'
import { listSponsorships } from '../../../sponsorships'

export default defineRoute({ ability: 'fundraising.sponsorship.view', rateLimit: 'default' }, async (_event, { actor }) => ({
  sponsorships: await listSponsorships(),
  canManage: (await can(actor, 'fundraising.sponsorship.manage')).allowed,
}))
