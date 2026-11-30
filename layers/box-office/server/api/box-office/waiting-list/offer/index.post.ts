// A waiting-list offer, for whoever has its link (BO-61). The token comes in the body, so it lands in no log.
import { z } from 'zod'
import { defineRoute, refuse } from '#kit'
import { offerByToken } from '../../../../waiting-list'

export default defineRoute({ public: true, rateLimit: 'default', input: z.object({ token: z.string().min(16).max(128) }).strict() }, async (_event, { input }) => { // not-policy: token length bounds
  const offer = await offerByToken(input.token)
  if (!offer) refuse('box-office.waitlist.not-found', 'This link does not open an offer.', { status: 404 })
  return offer
})
