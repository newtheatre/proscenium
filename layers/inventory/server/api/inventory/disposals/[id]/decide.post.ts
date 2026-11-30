// Approves or declines a proposed disposal (D2, INV-38): never by the person who proposed it, except an Owner.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { decideDisposal } from '../../../../disposals'
import { decideInput } from '../../../../../shared/disposals'

export default defineRoute({
  ability: 'inventory.disposal.approve',
  record: event => ['inventory.disposal', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: decideInput,
}, async (event, { input, unit, actor }) => {
  const disposalId = getRouterParam(event, 'id', { decode: true })!
  await decideDisposal(unit.view(), actor, disposalId, input.decision)
  return { disposalId }
})
