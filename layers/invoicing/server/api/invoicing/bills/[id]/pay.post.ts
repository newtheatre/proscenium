// Records a payment made against an approved bill (IE-22, IE-23): Payments posts it, this module allocates it.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { billPaymentFields, payBill } from '../../../../bill-payments'
import { requireBill } from '../../../../bills'

export default defineRoute({
  ability: 'payments.disbursement.record',
  record: event => ['invoicing.invoice', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: billPaymentFields,
}, async (_event, { record, input, unit }) => ({ disbursementId: await payBill(unit, await requireBill(record!.id), input) }))
