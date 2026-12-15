// PD-11: change one item of a template. Tasks already made from it keep what they were given.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { changeItem, itemPatch } from '../../../../../templates'

export default defineRoute({
  ability: 'productions.template.manage',
  record: event => ['productions.template', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: itemPatch,
}, async (event, { input, record, unit }) => {
  await changeItem(unit.view(), record!.id, getRouterParam(event, 'item')!, input)
  return { ok: true }
})
