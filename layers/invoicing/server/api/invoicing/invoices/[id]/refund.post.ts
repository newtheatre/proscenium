// Gives back money on a credit note as a refund of the card payment the invoice was paid with (IE-16).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { refundCard, refundFields } from '../../../../give-back'
import { requireInvoice } from '../../../../invoices'

export default defineRoute({
  ability: 'invoicing.payment.record',
  record: event => ['invoicing.invoice', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: refundFields,
}, async (_event, { record, input, unit, actor }) => refundCard(unit, actor, await requireInvoice(record!.id), input))
