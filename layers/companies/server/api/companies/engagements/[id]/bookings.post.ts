// CO-14: links a room booking to a hire.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { requireEngagement } from '../../../../engagements'
import { hireLinkInput, linkBooking } from '../../../../hires'

export default defineRoute({
  ability: 'companies.engagement.manage',
  record: event => ['companies.engagement', getRouterParam(event, 'id')],
  rateLimit: 'write',
  idempotent: true,
  input: hireLinkInput,
}, async (_event, { input, actor, record, unit }) => {
  await linkBooking(unit, actor, await requireEngagement(record!.id), input.bookingId)
  return { linked: true }
})
