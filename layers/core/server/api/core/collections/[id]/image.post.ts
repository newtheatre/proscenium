// Puts an uploaded, checked and described image to use on a collection (C-60).
import { z } from 'zod'
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { useCollectionImage } from '../../../../programme/collections'

export default defineRoute({
  ability: 'core.collection.manage',
  record: event => ['core.collection', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: z.object({ fileId: z.string().min(1).max(40) }).strict(), // not-policy: an id's bound
}, async (_event, { input, unit, record }) => {
  await useCollectionImage(unit, record!.id, input.fileId)
  return { id: record!.id }
})
