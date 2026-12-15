// Marks approved claims paid outside the app while Payments is off (ruling 8).
import { defineRoute } from '#kit'
import { markPaidOutside, paidOutsideInput } from '../../../paying'

export default defineRoute({ ability: 'budgets.claim.pay', rateLimit: 'write', input: paidOutsideInput }, async (_event, { input, unit, actor }) => {
  await markPaidOutside(unit, actor, input)
  return { claims: input.claims.length }
})
