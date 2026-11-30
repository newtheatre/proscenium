// Records that bad debt relief on a written-off VAT invoice was claimed (I-45); the journal itself is the treasurer's in Finance.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { recordRelief } from '../../../../vat'

export default defineRoute({ ability: 'invoicing.vat.claim', record: event => ['invoicing.invoice', getRouterParam(event, 'id', { decode: true })], rateLimit: 'write', input: z.object({}).strict() }, async (event, { actor, unit }) => {
  const invoiceId = getRouterParam(event, 'id', { decode: true })!
  await recordRelief(unit, actor, invoiceId)
  return { invoiceId }
})
