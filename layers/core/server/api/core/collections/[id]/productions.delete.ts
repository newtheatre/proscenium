// Takes productions out of a collection (C-60).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { removeFromCollection } from '../../../../programme/collections'
import { collectionMembers } from '../../../../programme/input'

export default defineRoute({
  ability: 'core.collection.manage',
  record: event => ['core.collection', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: collectionMembers,
}, async (_event, { input, unit, record }) => {
  await removeFromCollection(unit, record!.id, input.productionIds)
  return { id: record!.id }
})
