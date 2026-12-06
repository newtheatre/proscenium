// Marks a disposal done once the kit has physically gone (D2, D3, INV-39): the proposer or the approver.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { finishDisposal } from '../../../../disposals'

export default defineRoute({
  ability: 'inventory.item.view',
  record: event => ['inventory.disposal', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: z.object({}).strict(),
}, async (event, { unit, actor }) => {
  const disposalId = getRouterParam(event, 'id', { decode: true })!
  await finishDisposal(unit.view(), actor, disposalId)
  return { disposalId }
})
