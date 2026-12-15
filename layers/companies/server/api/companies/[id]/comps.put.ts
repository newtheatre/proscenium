// CT2, CT3: sets up or changes a company's complimentary tickets arrangement.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { requireCompany } from '../../../companies'
import { arrangementInput, setArrangement } from '../../../comp-arrangements'

export default defineRoute({
  ability: 'companies.comps.manage',
  record: event => ['companies.company', getRouterParam(event, 'id')],
  rateLimit: 'write',
  idempotent: true,
  input: arrangementInput,
}, async (_event, { input, actor, record, unit }) => {
  await setArrangement(unit, actor, await requireCompany(record!.id), input)
  return { ok: true }
})
