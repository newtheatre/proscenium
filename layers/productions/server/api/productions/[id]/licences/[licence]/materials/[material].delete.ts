// PD-25: remove an item recorded by mistake.
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { removeMaterial, requireMaterial } from '../../../../../../licence-materials'
import { requireLicence } from '../../../../../../licences'

export default defineRoute({
  ability: 'productions.licence.manage',
  record: event => ['core.production', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: z.object({}).strict(),
}, async (event, { record, unit }) => {
  const licence = await requireLicence(getRouterParam(event, 'licence') ?? '', record!.id)
  removeMaterial(unit.view(), licence.id, await requireMaterial(getRouterParam(event, 'material') ?? '', licence.id))
  return { ok: true }
})
