// PD-11: rename, describe, make the default for a kind, archive or restore a template.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { changeTemplate, requireTemplate, templatePatch } from '../../../../templates'

export default defineRoute({
  ability: 'productions.template.manage',
  record: event => ['productions.template', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: templatePatch,
}, async (_event, { input, record, unit }) => {
  changeTemplate(unit.view(), await requireTemplate(record!.id), input)
  return { ok: true }
})
