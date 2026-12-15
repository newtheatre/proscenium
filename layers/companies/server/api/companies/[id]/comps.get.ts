// A company's complimentary tickets arrangement (part 13), with the defaults a new one starts from.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { arrangementOf } from '../../../comp-arrangements'

export default defineRoute({
  ability: 'companies.company.view',
  record: event => ['companies.company', getRouterParam(event, 'id')],
  rateLimit: 'default',
}, async (_event, { actor, record }) => arrangementOf(actor, record!.id))
