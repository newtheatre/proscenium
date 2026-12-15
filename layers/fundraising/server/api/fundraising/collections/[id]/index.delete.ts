// Removes a count recorded by mistake, before it is checked.
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { discardCollection, requireCollection } from '../../../../collections'

export default defineRoute({
  ability: 'fundraising.collection.record',
  record: event => ['fundraising.collection', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: z.object({}).strict(),
}, async (_event, { record, unit }) => {
  discardCollection(unit.view(), await requireCollection(record!.id))
  return { removed: true }
})
