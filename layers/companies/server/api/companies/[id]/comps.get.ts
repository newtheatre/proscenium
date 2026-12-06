// A company's complimentary tickets arrangement (part 13), with the defaults a new one starts from.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { arrangementOf } from '../../../comp-arrangements'

export default defineRoute({
  ability: 'companies.company.view',
  record: event => ['companies.company', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { actor, record }) => arrangementOf(actor, record!.id))
