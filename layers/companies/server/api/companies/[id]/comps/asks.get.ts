// CO-49: a company's complimentary tickets for its contacts: what is on offer, what is left, and the asks.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { compTicketsOf } from '../../../../comp-asks'

export default defineRoute({
  ability: 'companies.comps.ask',
  record: event => ['companies.company', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { record }) => compTicketsOf(record!.id))
