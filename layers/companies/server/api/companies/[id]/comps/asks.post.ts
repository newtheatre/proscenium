// CO-49, CT5 to CT7: a contact asks for complimentary tickets for someone, for the company.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { askForCompany, askInput } from '../../../../comp-asks'

export default defineRoute({
  ability: 'companies.comps.ask',
  record: event => ['companies.company', getRouterParam(event, 'id')],
  rateLimit: 'write',
  idempotent: true,
  input: askInput,
}, async (_event, { input, record, unit }) => askForCompany(unit, record!.id, input))
