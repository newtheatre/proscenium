// Excuses one item from a kind its category carries, with a reason, or makes it apply again (INV-34, N3).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { setApplies } from '../../../../inspections'
import { excuseInput } from '../../../../../shared/inspections'

export default defineRoute({
  ability: 'inventory.item.edit',
  record: event => ['inventory.item', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: excuseInput,
}, async (event, { input, unit, actor }) => {
  const itemId = getRouterParam(event, 'id', { decode: true })!
  await setApplies(unit.view(), itemId, input, actor.accountId ?? null)
  return { itemId }
})
