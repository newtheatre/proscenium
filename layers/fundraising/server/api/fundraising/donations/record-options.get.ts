// What the Record a gift form offers (C4), and whether the person picker may be used.
import { can, defineRoute } from '#kit'
import { recordOptions } from '../../../recording'

export default defineRoute({ ability: 'fundraising.donation.record', rateLimit: 'default' }, async (_event, { actor }) => ({
  ...await recordOptions(actor),
  canSearch: (await can(actor, 'core.account.search')).allowed,
}))
