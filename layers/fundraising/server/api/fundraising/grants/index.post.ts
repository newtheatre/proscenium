// Records an opportunity to apply for, which starts planned (FR-49).
import { defineRoute } from '#kit'
import { createGrant, grantFields } from '../../../grants'

export default defineRoute({ ability: 'fundraising.grant.manage', rateLimit: 'write', idempotent: true, input: grantFields }, async (_event, { input, unit }) => ({
  grantId: await createGrant(unit.view(), input),
}))
