// Records what happens to the bookings when the performance is next cancelled, rescheduled or moved
// (BO-52, BO-53), for that kind of change. The core's change then goes through, and its event carries the decision out.
import { z } from 'zod'
import { getRouterParam } from 'nuxt/server'
import { defineRoute, refuse } from '#kit'
import { decide } from '../../../../../change'

const KIND = z.enum(['cancel', 'reschedule', 'move'])

export default defineRoute({
  ability: 'box-office.performance.manage',
  record: event => ['core.performance', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: z.object({ decision: z.enum(['refund_all', 'offer_exchange', 'keep']) }).strict(),
}, async (event, { input, record, actor, unit }) => {
  const kind = KIND.safeParse(getRouterParam(event, 'kind', { decode: true }))
  if (!kind.success) refuse('core.not-found', 'There is no such kind of change.', { status: 404 })
  await decide(unit.view(), record!.id!, { decision: input.decision, kind: kind.data }, actor.accountId!)
  return { decision: input.decision, kind: kind.data }
})
