// Records a refund the provider turned down as paid another way, posted from that method's account (ruling 4).
import { z } from 'zod'
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { payRefundOtherwise } from '../../../../refunds'
import { REFUND_PAID_BY } from '../../../../db/schema'

export default defineRoute({
  ability: 'payments.refund.approve',
  record: event => ['payments.refund', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: z.object({ method: z.enum(REFUND_PAID_BY) }).strict(),
}, async (_event, { record, unit, input }) => payRefundOtherwise(unit.view(), record!.id, input.method))
