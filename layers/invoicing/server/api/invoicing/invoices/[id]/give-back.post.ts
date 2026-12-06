// Records money paid back on a credit note by bank transfer, cheque or the like (IE-16).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { paidBackFields, payBack } from '../../../../give-back'
import { requireInvoice } from '../../../../invoices'

export default defineRoute({
  ability: 'payments.disbursement.record',
  record: event => ['invoicing.invoice', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: paidBackFields,
}, async (_event, { record, input, unit }) => ({ disbursementId: await payBack(unit, await requireInvoice(record!.id), input) }))
