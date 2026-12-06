// After issue: corrects the email, the staff note or whether reminders go (I-15); a draft uses PUT.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { issuedFields } from '../../../../shared/invoices'
import { amendIssued, requireInvoice } from '../../../invoices'

export default defineRoute({
  ability: 'invoicing.invoice.issue',
  record: event => ['invoicing.invoice', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: issuedFields,
}, async (_event, { input, record, unit }) => {
  const invoice = await requireInvoice(record!.id)
  amendIssued(unit, invoice, input)
  return { invoiceId: invoice.id }
})
