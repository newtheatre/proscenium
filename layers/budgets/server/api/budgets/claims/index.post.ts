// Starts a claim as a draft (BC-19), optionally fulfilling one of the person's approved requests (BC-27).
// Sent with its first item, the draft and the item are made together and the claim takes the item's description as its title.
import { defineRoute } from '#kit'
import { createClaim } from '../../../claims'
import { newClaimFields } from '../../../claim-input'

export default defineRoute({ ability: 'budgets.claim.make', rateLimit: 'write', idempotent: true, input: newClaimFields }, async (_event, { input, unit, actor }) => (
  await createClaim(unit, actor, input)
))
