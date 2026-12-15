// FR-25: starts the one claim being prepared, gathering gifts received up to a day.
import { defineRoute } from '#kit'
import { startClaim, startFields } from '../../../claims'

export default defineRoute({ ability: 'fundraising.claim.prepare', rateLimit: 'write', idempotent: true, input: startFields }, async (_event, { input, actor, unit }) =>
  startClaim(unit.view(), actor, input.upTo))
