// Confirms a request (SP-26, rule A4); for a room booked elsewhere, with its owner's reference (E2).
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { decideConfirm } from '../../../../decisions'

export default defineRoute({
  ability: 'spaces.booking.decide',
  record: event => ['spaces.booking', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: z.object({ note: z.string().trim().max(500).nullish(), reference: z.string().trim().max(120).nullish(), overrideReason: z.string().trim().max(300).nullish() }).strict(), // not-policy: as the table's CHECKs
}, async (event, { actor, input, unit }) => {
  const booking = await decideConfirm(unit.view(), getRouterParam(event, 'id', { decode: true })!, actor.accountId!, { note: input.note ?? null, reference: input.reference ?? null, overrideReason: input.overrideReason ?? null, actor })
  return { bookingId: booking.id }
})
