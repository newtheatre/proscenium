// Logs a supplier's credit note against an approved bill, for someone else to approve (IE-15, I-10, I-27).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requireBill } from '../../../../bills'
import { logSupplierCredit, supplierCreditFields } from '../../../../supplier-credits'

export default defineRoute({
  ability: 'invoicing.bill.log',
  record: event => ['invoicing.invoice', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: supplierCreditFields,
}, async (_event, { record, input, unit, actor }) => logSupplierCredit(unit, actor, await requireBill(record!.id), input))
