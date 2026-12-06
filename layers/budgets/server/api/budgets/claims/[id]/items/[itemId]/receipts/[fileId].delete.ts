// Removes a receipt from an item of a draft or returned claim.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { removeReceipt, requireClaim, requireItem } from '../../../../../../../claims'

export default defineRoute({ ability: 'signed-in', rateLimit: 'write', input: z.object({}) }, async (event, { unit, actor }) => {
  const claim = await requireClaim(getRouterParam(event, 'id', { decode: true }))
  const item = await requireItem(claim, getRouterParam(event, 'itemId', { decode: true }))
  await removeReceipt(unit, actor, { claim, item }, getRouterParam(event, 'fileId', { decode: true }) ?? '')
  return { itemId: item.id }
})
