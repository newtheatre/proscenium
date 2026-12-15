// PD-25: a hired script or score, with when it came and when it goes back.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { addMaterial, materialInput } from '../../../../../../licence-materials'
import { requireLicence } from '../../../../../../licences'

export default defineRoute({
  ability: 'productions.licence.manage',
  record: event => ['core.production', getRouterParam(event, 'id')],
  rateLimit: 'write',
  idempotent: true,
  input: materialInput,
}, async (event, { input, record, unit }) => ({ id: addMaterial(unit.view(), (await requireLicence(getRouterParam(event, 'licence') ?? '', record!.id)).id, input) }))
