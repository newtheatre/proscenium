// IE-12: back from the card form, the page asks for the payment's answer before the webhook brings it.
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { checkCard } from '../../../../pay-online'

export default defineRoute({ public: true, tokens: ['token'], rateLimit: 'write', input: z.object({ intentId: z.string().min(1).max(64) }).strict() }, async (event, { input }) => { // not-policy: an id's length
  await checkCard(getRouterParam(event, 'token')!, input.intentId)
  return { ok: true }
})
