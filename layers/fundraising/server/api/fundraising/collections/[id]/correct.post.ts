// Puts a handed-over collection for another charity right, with a reason (SD8).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requireCollection } from '../../../../collections'
import { collectionCorrection, correctCollection } from '../../../../collection-correction'

export default defineRoute({
  ability: 'fundraising.collection.correct',
  record: event => ['fundraising.collection', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: collectionCorrection,
}, async (_event, { input, record, unit }) => {
  await correctCollection(unit.view(), await requireCollection(record!.id), input)
  return { collectionId: record!.id }
})
