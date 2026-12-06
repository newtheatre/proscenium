// The second counter confirms the count with their own total (SD3).
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { checkCollection, requireCollection } from '../../../../collections'

export default defineRoute({
  ability: 'fundraising.collection.record',
  record: event => ['fundraising.collection', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: z.object({ countedMinor: z.number().int().min(1) }).strict(),
}, async (_event, { actor, input, record, unit }) => {
  await checkCollection(unit.view(), actor, await requireCollection(record!.id), input.countedMinor)
  return { collectionId: record!.id }
})
