// The buyer swaps their own tickets to another performance of the same show (BO-55), from the
// booking's link or as its signed-in owner. With `preview`, says what it costs or gives back.
import { z } from 'zod'
import { defineRoute, idSchema } from '#kit'
import { buyerExchangeQuote, exchangeFromLink } from '../../../../../buyer-exchange'
import { fromRequest } from '../../../../../links'
import { orderKeyOf } from '../../../../../order-key'

export default defineRoute({
  public: true,
  rateLimit: 'write',
  idempotent: true,
  input: z.object({
    performanceId: z.string().min(1).max(64), // not-policy: shape bound
    lineIds: z.array(idSchema('orl')).min(1).max(50).optional(), // not-policy: shape bound
    preview: z.boolean().optional(),
    expectedDueMinor: z.number().int().optional(),
  }).strict(),
}, async (event, { actor, input, unit }) => {
  const key = orderKeyOf(event, actor)
  const ask = { performanceId: input.performanceId, lineIds: input.lineIds }
  if (input.preview || input.expectedDueMinor === undefined) return buyerExchangeQuote(key, ask)
  // The message carries the booking's new link; a payment may settle later, with no request at hand.
  await fromRequest(event)
  return exchangeFromLink(unit.view(), key, { ...ask, expectedDueMinor: input.expectedDueMinor })
})
