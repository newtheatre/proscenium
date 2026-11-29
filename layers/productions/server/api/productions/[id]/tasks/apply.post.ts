// PD-12: apply a production template; items already made from it are skipped.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { getProduction } from '#modules/core'
import { applyTemplate } from '../../../../tasks'
import { requireTemplate } from '../../../../templates'

export default defineRoute({
  ability: 'productions.task.manage',
  record: event => ['core.production', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: z.object({ templateId: z.string().min(1) }),
}, async (_event, { actor, input, record, unit }) => {
  await getProduction(record!.id)
  await requireTemplate(input.templateId)
  return { made: await applyTemplate(unit.view(), actor, record!.id, input.templateId) }
})
