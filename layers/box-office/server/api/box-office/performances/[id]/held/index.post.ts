// Settles the money still held for a cancelled performance (after-sale review L2): refund every booking
// still holding tickets, one job each as a decision to refund everyone does, or keep it as ticket income.
import { z } from 'zod'
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { keepHeld, refundHeld } from '../../../../../held'

export default defineRoute({
  ability: 'box-office.performance.manage',
  record: event => ['core.performance', getRouterParam(event, 'id')],
  rateLimit: 'write',
  idempotent: true,
  input: z.object({ action: z.enum(['refund', 'keep']), expectedMinor: z.number().int().nonnegative() }).strict(),
}, async (_event, { input, record, unit }) => {
  if (input.action === 'keep') return { kept: await keepHeld(unit.view(), record!.id!, input.expectedMinor) }
  return refundHeld(unit.view(), record!.id!, input.expectedMinor)
})
