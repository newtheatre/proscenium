// Rule G5 and CO-10: merges this company into another, which is kept; undone from the merge's own route.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requireCompany } from '../../../companies'
import { mergeCompanies, mergeInput } from '../../../merges'

export default defineRoute({
  ability: 'companies.company.merge',
  record: event => ['companies.company', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: mergeInput,
}, async (_event, { actor, input, record, unit }) => {
  const [merged, survivor] = await Promise.all([requireCompany(record!.id), requireCompany(input.intoId)])
  return { mergeId: await mergeCompanies(unit, actor, merged, survivor) }
})
