// Adds an item to a draft or returned claim (BC-19).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { addItem, requireClaim } from '../../../../../claims'
import { itemFields } from '../../../../../claim-input'

export default defineRoute({ ability: 'signed-in', rateLimit: 'write', input: itemFields }, async (event, { input, unit, actor }) => {
  const claim = await requireClaim(getRouterParam(event, 'id', { decode: true }))
  return { itemId: await addItem(unit, actor, claim, input) }
})
