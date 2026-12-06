// The Undo of a confirm (rule A4): the request waits again, while its booker has not yet been told.
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { undoConfirm } from '../../../../decisions'

export default defineRoute({
  ability: 'spaces.booking.decide',
  record: event => ['spaces.booking', getRouterParam(event, 'id')],
  rateLimit: 'write',
  idempotent: true,
  input: z.object({}).strict(),
}, async (event, { actor, unit }) => {
  await undoConfirm(unit.view(), getRouterParam(event, 'id')!, actor.accountId!)
  return { bookingId: getRouterParam(event, 'id')! }
})
