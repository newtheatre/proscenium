// Records a bank transfer or cheque received against an issued invoice (IE-13, I-21), or paid back by a
// supplier on their credit note (I-29).
import { getRouterParam } from 'nuxt/server'
import { defineRoute, refuse } from '#kit'
import { getInvoice } from '../../../../invoices'
import { paymentFields, recordPayment } from '../../../../receipts'

export default defineRoute({
  ability: 'invoicing.payment.record',
  record: event => ['invoicing.invoice', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: paymentFields,
}, async (_event, { record, input, unit, actor }) => {
  if (!actor.accountId) refuse('core.access.denied', 'Sign in to record a payment.', { status: 401 })
  const invoice = await getInvoice(record!.id)
  if (!invoice) refuse('core.not-found', 'There is no such invoice.', { status: 404 })
  return { invoiceId: invoice!.id, ...(await recordPayment(unit, actor.accountId!, invoice!, input)) }
})
