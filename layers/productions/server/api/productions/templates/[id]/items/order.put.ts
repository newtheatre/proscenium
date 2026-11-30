// PD-11: the template's items in a new order, after a drag or its keyboard equivalent.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { orderInput, orderItems } from '../../../../../templates'

export default defineRoute({
  ability: 'productions.template.manage',
  record: event => ['productions.template', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: orderInput,
}, async (_event, { input, record, unit }) => {
  await orderItems(unit.view(), record!.id, input.ids)
  return { ok: true }
})
