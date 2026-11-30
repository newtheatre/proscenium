// The breakdown's order, as the planner drags it.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { unitOrder } from '../../../../../../shared/units'
import { orderUnits } from '../../../../../units'

export default defineRoute({
  ability: 'rehearsals.schedule.manage',
  record: event => ['core.production', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: unitOrder,
}, async (event, { input, unit }) => {
  await orderUnits(unit.view(), getRouterParam(event, 'id', { decode: true })!, input.ids)
  return { ok: true }
})
