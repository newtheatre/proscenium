// Takes a collection's image off (C-60); core keeps the file for a while, so it can be put back.
import { z } from 'zod'
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { removeCollectionImage } from '../../../../programme/collections'

export default defineRoute({
  ability: 'core.collection.manage',
  record: event => ['core.collection', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: z.object({}).strict(),
}, async (_event, { unit, record }) => {
  await removeCollectionImage(unit, record!.id)
  return { id: record!.id }
})
