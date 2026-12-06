// PP-18 and test I-12: an act taken out of a line-up, its core item and placement together.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { lineUpRemove, removeFromLineUp } from '../../../../../line-ups'
import { requirePlan } from '../../../../../plans'

export default defineRoute({
  ability: 'programme-planning.placement.manage',
  record: event => ['programme-planning.plan', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: lineUpRemove,
}, async (event, { input, record, unit }) => {
  await removeFromLineUp(unit, await requirePlan(record!.id), getRouterParam(event, 'item', { decode: true }), input)
  return { removed: true }
})
