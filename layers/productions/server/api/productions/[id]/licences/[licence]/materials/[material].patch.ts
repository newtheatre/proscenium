// PD-25: change an item, or record it received or returned.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { changeMaterial, materialPatch, requireMaterial } from '../../../../../../licence-materials'
import { requireLicence } from '../../../../../../licences'

export default defineRoute({
  ability: 'productions.licence.manage',
  record: event => ['core.production', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: materialPatch,
}, async (event, { input, record, unit }) => {
  const licence = await requireLicence(getRouterParam(event, 'licence') ?? '', record!.id)
  changeMaterial(unit.view(), licence.id, await requireMaterial(getRouterParam(event, 'material') ?? '', licence.id), input)
  return { ok: true }
})
