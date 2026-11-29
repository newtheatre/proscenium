// C7 Gift Aid claims: newest first, what waits for a claim and why the rest cannot be claimed.
import { can, defineRoute } from '#kit'
import { claimable, listClaims } from '../../../claims'

export default defineRoute({ ability: 'fundraising.claim.prepare', rateLimit: 'default' }, async (_event, { actor }) => ({
  claims: await listClaims(),
  ...await claimable(),
  canPrepare: (await can(actor, 'fundraising.claim.prepare')).allowed,
}))
