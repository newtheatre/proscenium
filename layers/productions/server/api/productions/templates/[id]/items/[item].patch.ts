// PD-11: change one item of a template. Tasks already made from it keep what they were given.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { changeItem, itemPatch } from '../../../../../templates'

export default defineRoute({
  ability: 'productions.template.manage',
  record: event => ['productions.template', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: itemPatch,
}, async (event, { input, record, unit }) => {
  await changeItem(unit.view(), record!.id, getRouterParam(event, 'item', { decode: true })!, input)
  return { ok: true }
})
