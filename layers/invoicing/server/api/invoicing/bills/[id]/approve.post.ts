// Approves a submitted bill, or a supplier's credit note, and posts it once (IE-20, IE-15); never by
// whoever logged it (I-10).
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { approveBill, requireBill } from '../../../../bills'
import { approveSupplierCredit } from '../../../../supplier-credits'

export default defineRoute({
  ability: 'invoicing.bill.approve',
  record: event => ['invoicing.invoice', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: z.object({ version: z.number().int().min(0), expectedTotalMinor: z.number().int().min(0) }).strict(),
}, async (_event, { record, input, unit, actor }) => {
  const bill = await requireBill(record!.id)
  if (bill.kind === 'credit_note') await approveSupplierCredit(unit, actor, bill, input)
  else await approveBill(unit, actor, bill, input)
  return { billId: bill.id }
})
