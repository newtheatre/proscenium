// Deletes a draft bill, or discards a supplier's credit note waiting for approval; an approved bill is
// undone only by a supplier's credit note.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { deleteBill, requireBill } from '../../../bills'
import { discardSupplierCredit } from '../../../supplier-credits'

export default defineRoute({ ability: 'invoicing.bill.log', rateLimit: 'write', input: z.object({ version: z.number().int().min(0) }).strict() }, async (event, { input, unit }) => {
  const bill = await requireBill(getRouterParam(event, 'id', { decode: true }))
  if (bill.kind === 'credit_note') discardSupplierCredit(unit, bill, input.version)
  else deleteBill(unit, bill, input.version)
  return { deleted: true }
})
