// PD-11: remove an item; tasks made from it stay, with the dates they have.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { removeItem } from '../../../../../templates'

export default defineRoute({
  ability: 'productions.template.manage',
  record: event => ['productions.template', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: z.object({}).strict(),
}, async (event, { record, unit }) => {
  removeItem(unit.view(), record!.id, getRouterParam(event, 'item', { decode: true })!)
  return { ok: true }
})
