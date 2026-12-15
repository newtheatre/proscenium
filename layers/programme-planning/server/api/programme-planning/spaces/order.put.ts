// PP-23: the order of the board's spaces, left to right.
import { defineRoute } from '#kit'
import { orderInput, orderSpaces } from '../../../spaces'

export default defineRoute({
  ability: 'programme-planning.plan.manage',
  rateLimit: 'write',
  idempotent: true,
  input: orderInput,
}, async (_event, { input, unit }) => {
  orderSpaces(unit, input.spaceIds)
  return { ok: true }
})
