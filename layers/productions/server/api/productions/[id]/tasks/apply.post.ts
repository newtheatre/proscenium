// PD-12: apply a production template; items already made from it are skipped, and with skipDuplicates (PD-47)
// those whose title the production already has from another template.
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { getProduction } from '#modules/core'
import { applyTemplate } from '../../../../tasks'
import { requireTemplate } from '../../../../templates'

export default defineRoute({
  ability: 'productions.task.manage',
  record: event => ['core.production', getRouterParam(event, 'id')],
  rateLimit: 'write',
  idempotent: true,
  input: z.object({ templateId: z.string().min(1), skipDuplicates: z.boolean().optional() }),
}, async (_event, { actor, input, record, unit }) => {
  await getProduction(record!.id)
  await requireTemplate(input.templateId)
  return { made: await applyTemplate(unit.view(), actor, { productionId: record!.id, templateId: input.templateId, skipDuplicates: input.skipDuplicates }) }
})
