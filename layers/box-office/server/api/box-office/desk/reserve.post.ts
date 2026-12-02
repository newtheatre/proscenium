// A booking taken for somebody at the desk or by phone, reserved to pay later (BO-34): the basket
// is written in a unit of its own, then reserved under the buyer's own rules; refused, it lets go at once.
import { z } from 'zod'
import { createUnit, defineRoute, isRefusal, nowMs } from '#kit'
import { tillPricing } from '#modules/payments'
import { prepareDeskReservation, reserveForBuyer } from '../../../desk-reservation'
import { fromRequest } from '../../../links'
import { letGoBasket } from '../../../release'

export default defineRoute({
  // Selling is asked of the performance named, inside.
  ability: 'box-office.order.view',
  rateLimit: 'write',
  idempotent: true,
  // The box office panel's own input, as it gives the till; checked inside.
  input: z.object({
    sale: z.unknown(),
    expectedTotalMinor: z.number().int().min(0),
    accountId: z.string().min(1).max(64).optional(), // not-policy: shape bound
    email: z.email().max(254).optional(), // not-policy: the longest address
    // The till's codes and promotions picked, which the total shown was priced with.
    pricing: tillPricing.optional(),
  }).strict().refine(i => !(i.accountId && i.email), { message: 'A reservation goes to an address or a person, not both.' }),
}, async (event, { input, unit }) => {
  await fromRequest(event)
  const basket = createUnit()
  const prepared = await prepareDeskReservation(basket.view(), input)
  await basket.commit()
  // The reservation's own guards refuse at commit, so it commits here, where a refusal can be caught.
  try {
    const reserved = await reserveForBuyer(unit.view(), prepared)
    await unit.commit()
    return reserved
  }
  catch (error) {
    if (isRefusal(error)) {
      const undo = createUnit()
      letGoBasket(undo.view(), prepared.orderId, nowMs())
      await undo.commit()
    }
    throw error
  }
})
