// Tries a refund the provider turned down again, as a new refund approved as the first was (ruling 4).
import { z } from 'zod'
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { retryRefund } from '../../../../refunds'

export default defineRoute({
  ability: 'payments.refund.approve',
  record: event => ['payments.refund', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: z.object({}).strict(),
}, async (_event, { record, unit }) => retryRefund(unit.view(), record!.id))
