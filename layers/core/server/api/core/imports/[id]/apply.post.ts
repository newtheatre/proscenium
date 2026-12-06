// Applies the import as drafts, once the person confirms the counts the preview shows (C-63, IM1).
import { z } from 'zod'
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { applyImport } from '../../../../programme/import/apply'
import { importView } from '../../../../programme/import/view'

export default defineRoute({
  ability: 'core.programme.import',
  rateLimit: 'write',
  input: z.object({ new: z.number().int().min(0), updated: z.number().int().min(0), confirmNone: z.boolean().optional() }),
}, async (event, { input, unit }) => {
  const id = getRouterParam(event, 'id', { decode: true }) ?? ''
  await applyImport(unit.view(), id, input)
  await unit.commit()
  return importView(id)
})
