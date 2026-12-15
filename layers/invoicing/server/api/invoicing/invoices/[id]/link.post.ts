// Copy payment link (S2, IE-11a): the open invoice's link to its public page. Only the token's hash is
// kept, so the server derives the current link, or makes a fresh one once it has lapsed.
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { requireInvoice } from '../../../../invoices'
import { paymentLink } from '../../../../sending'

export default defineRoute({
  ability: 'invoicing.invoice.issue',
  record: event => ['invoicing.invoice', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: z.object({}).strict(),
}, async (_event, { record, unit }) => ({ url: await paymentLink(unit, await requireInvoice(record!.id)) }))
