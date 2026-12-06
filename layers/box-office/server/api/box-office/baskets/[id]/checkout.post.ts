// Pay (BO-10, BO-12): the basket goes on to payment, its seats kept for the payment window. An
// order with nothing to pay is confirmed here and now, and its tickets come back in the answer.
// No bot check here: holding the seats took one, and only that basket's secret token opens this.
import { z } from 'zod'
import { getRequestHeader, getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { startCheckout } from '../../../../checkout'
import { fromRequest } from '../../../../links'
import { extrasInput } from '../../../../extras'

export default defineRoute({
  public: true,
  rateLimit: 'write',
  input: z.object({
    expectedTotalMinor: z.number().int().min(0),
    email: z.string().trim().email().max(254).optional(), // not-policy: the longest address the mail standards allow
    name: z.string().trim().min(1).max(120).optional(), // not-policy: shape bound
    // That everyone using the tickets is old enough, for a production only for people over an age.
    ageConfirmed: z.boolean().optional(),
    // Extras chosen beside the tickets, such as a gift; left out, the checkout is as it always was.
    extras: extrasInput.optional(),
  }).strict(),
}, async (event, { input, unit }) => {
  await fromRequest(event)
  return startCheckout(unit.view(), { orderId: getRouterParam(event, 'id', { decode: true })!, token: getRequestHeader(event, 'x-basket-token') ?? '', ...input })
})
