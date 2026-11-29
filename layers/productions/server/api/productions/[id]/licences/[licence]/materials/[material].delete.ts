// PD-25: remove an item recorded by mistake.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { removeMaterial, requireMaterial } from '../../../../../../licence-materials'
import { requireLicence } from '../../../../../../licences'

export default defineRoute({
  ability: 'productions.licence.manage',
  record: event => ['core.production', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: z.object({}).strict(),
}, async (event, { record, unit }) => {
  const licence = await requireLicence(getRouterParam(event, 'licence', { decode: true }) ?? '', record!.id)
  removeMaterial(unit.view(), licence.id, await requireMaterial(getRouterParam(event, 'material', { decode: true }) ?? '', licence.id))
  return { ok: true }
})
