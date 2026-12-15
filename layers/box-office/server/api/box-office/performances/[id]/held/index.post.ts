// Settles the money still held for a cancelled performance (after-sale review L2): refund every booking
// still holding tickets, as a decision to refund everyone does, or keep it as ticket income. Keeping
// buyers' money for a show that never happened is a finance decision made by someone who sees the
// bookings, so it asks for closing a period as well as managing the performance (week review ruling 5).
import { z } from 'zod'
import { getRouterParam } from 'h3'
import { defineRoute, requireAbility } from '#kit'
import { keepHeld, refundHeld } from '../../../../../held'

export default defineRoute({
  ability: 'signed-in',
  record: event => ['core.performance', getRouterParam(event, 'id')],
  rateLimit: 'write',
  idempotent: true,
  input: z.object({ action: z.enum(['refund', 'keep']), expectedMinor: z.number().int().nonnegative() }).strict(),
}, async (_event, { input, record, actor, unit }) => {
  await requireAbility(actor, 'box-office.performance.manage', record!)
  if (input.action === 'keep') {
    await requireAbility(actor, 'finance.period.close')
    return { kept: await keepHeld(unit.view(), record!.id!, input.expectedMinor) }
  }
  return refundHeld(unit.view(), record!.id!, input.expectedMinor)
})
