// Removes a photo or a document from an item (INV-10).
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { removeItemFile } from '../../../../../item-files'

export default defineRoute({
  ability: 'inventory.item.edit',
  record: event => ['inventory.item', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: z.object({}).strict(),
}, async (event, { record, unit }) => {
  await removeItemFile(unit.view(), record!.id, getRouterParam(event, 'fileId', { decode: true }) ?? '')
  return { itemId: record!.id }
})
