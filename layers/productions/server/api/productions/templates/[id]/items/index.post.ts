// PD-11: an item at the end of the template; its "closes when" is checked against the references now.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { addItem, itemInput, requireTemplate } from '../../../../../templates'

export default defineRoute({
  ability: 'productions.template.manage',
  record: event => ['productions.template', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: itemInput,
}, async (_event, { input, record, unit }) => {
  await requireTemplate(record!.id)
  return { id: await addItem(unit.view(), record!.id, input) }
})
