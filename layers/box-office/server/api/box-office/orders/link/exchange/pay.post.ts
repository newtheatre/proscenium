// Starts the online payment for a swap that costs more (BO-55), for whoever holds the booking's link.
// The answer says where the buyer goes next: the provider's page or its form.
import { z } from 'zod'
import { defineRoute, idSchema } from '#kit'
import { relyingParty } from '#modules/core'
import { payExchange } from '../../../../../buyer-exchange'
import { fromRequest } from '../../../../../links'
import { orderKeyOf } from '../../../../../order-key'

export default defineRoute({
  public: true,
  rateLimit: 'write',
  idempotent: true,
  input: z.object({ exchangeId: idSchema('exch') }).strict(),
}, async (event, { actor, input }) => {
  await fromRequest(event)
  return payExchange(orderKeyOf(event, actor), input.exchangeId, (await relyingParty(event)).origin)
})
