// Records the day the money reached the charity, which fixes the collection (SD8).
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { handOver, requireCollection } from '../../../../collections'

export default defineRoute({
  ability: 'fundraising.collection.record',
  record: event => ['fundraising.collection', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: z.object({ handedOverOn: z.iso.date() }).strict(),
}, async (_event, { input, record, unit }) => {
  await handOver(unit.view(), await requireCollection(record!.id), input.handedOverOn)
  return { collectionId: record!.id }
})
