// PP-04 and rule P7: a draft placement and its performance removed from the board.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { remove, removeInput } from '../../../../../placements'
import { requirePlan } from '../../../../../plans'

export default defineRoute({
  ability: 'programme-planning.placement.manage',
  record: event => ['programme-planning.plan', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: removeInput,
}, async (event, { input, record, unit }) => {
  await remove(unit, await requirePlan(record!.id), getRouterParam(event, 'performance', { decode: true }), input)
  return { removed: true }
})
