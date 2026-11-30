// Proposes an item's disposal, or part of a counted one (D1, D5, INV-38); a second person approves it.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { proposeDisposal } from '../../../../disposals'
import { proposeInput } from '../../../../../shared/disposals'

export default defineRoute({
  ability: 'inventory.item.edit',
  record: event => ['inventory.item', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: proposeInput,
}, async (event, { input, unit, actor }) => {
  return { disposalId: await proposeDisposal(unit.view(), actor, getRouterParam(event, 'id', { decode: true })!, input) }
})
