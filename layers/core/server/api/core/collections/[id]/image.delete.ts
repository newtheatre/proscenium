// Takes a collection's image off (C-60); core keeps the file for a while, so it can be put back.
import { z } from 'zod'
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { removeCollectionImage } from '../../../../programme/collections'

export default defineRoute({
  ability: 'core.collection.manage',
  record: event => ['core.collection', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: z.object({}).strict(),
}, async (_event, { unit, record }) => {
  await removeCollectionImage(unit, record!.id)
  return { id: record!.id }
})
