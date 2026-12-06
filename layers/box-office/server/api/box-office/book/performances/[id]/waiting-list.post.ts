// Joining the waiting list for a sold-out performance (BO-60): a party size and an address, only for a
// party the house cannot seat. The address is emailed to confirm the place.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute, idSchema } from '#kit'
import { joinWaitingList } from '../../../../../waiting-list'
import { fromRequest } from '../../../../../links'

export default defineRoute({
  public: true,
  rateLimit: 'public-form',
  protect: 'turnstile',
  input: z.object({
    // The bound of a request's shape; the order cap is the setting box-office.orders.seat-cap.
    partySize: z.number().int().min(1).max(50), // not-policy: shape bound
    email: z.email().max(254), // not-policy: the longest address
    bandId: idSchema('band').optional(),
  }).strict(),
}, async (event, { input, unit }) => {
  await fromRequest(event)
  return joinWaitingList(unit.view(), { performanceId: getRouterParam(event, 'id', { decode: true })!, ...input })
})
