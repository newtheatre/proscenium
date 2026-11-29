// FR-39: banks a checked collection for a fund through Payments, which makes its donations (SD2, SD3).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requireCollection } from '../../../../collections'
import { bankCollection, bankFields } from '../../../../collection-bank'

export default defineRoute({
  ability: 'fundraising.collection.record',
  record: event => ['fundraising.collection', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: bankFields,
}, async (_event, { actor, input, record, unit }) => {
  await bankCollection(unit.view(), actor, await requireCollection(record!.id), input)
  return { collectionId: record!.id }
})
