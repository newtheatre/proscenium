// CO-14: takes a room booking off a hire; the booking stays in Spaces.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { requireEngagement } from '../../../../../engagements'
import { unlinkBooking } from '../../../../../hires'

export default defineRoute({
  ability: 'companies.engagement.manage',
  record: event => ['companies.engagement', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: z.object({}).strict(),
}, async (event, { record, unit }) => {
  unlinkBooking(unit, await requireEngagement(record!.id), getRouterParam(event, 'booking', { decode: true }) ?? '')
  return { removed: true }
})
