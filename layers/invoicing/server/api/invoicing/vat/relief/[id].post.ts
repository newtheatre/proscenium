// Claims bad debt relief on a written-off VAT invoice (I-45): its VAT goes back to Finance's VAT on purchases.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { recordRelief, reliefFields } from '../../../../vat'

export default defineRoute({ ability: 'invoicing.vat.claim', record: event => ['invoicing.invoice', getRouterParam(event, 'id', { decode: true })], rateLimit: 'write', input: reliefFields }, async (event, { actor, unit, input }) => {
  const invoiceId = getRouterParam(event, 'id', { decode: true })!
  await recordRelief(unit, actor, invoiceId, input)
  return { invoiceId }
})
