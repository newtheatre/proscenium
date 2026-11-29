// PD-21: change a licence's work, holder or terms. A typed return date pins it.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { changeLicence, licencePatch, requireLicence } from '../../../../../licences'

export default defineRoute({
  ability: 'productions.licence.manage',
  record: event => ['core.production', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: licencePatch,
}, async (event, { input, record, unit }) => {
  await changeLicence(unit.view(), await requireLicence(getRouterParam(event, 'licence') ?? '', record!.id), input)
  return { ok: true }
})
