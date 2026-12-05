// CT9: a contact withdraws the company's waiting ask, or cancels its tickets, before the performance starts.
import { z } from 'zod'
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { cancelForCompany } from '../../../../../../comp-asks'

export default defineRoute({
  ability: 'companies.comps.ask',
  record: event => ['companies.company', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: z.object({}).strict(),
}, async (event, { actor, record, unit }) => {
  await cancelForCompany(unit, actor, record!.id, getRouterParam(event, 'request') ?? '')
  return { ok: true }
})
