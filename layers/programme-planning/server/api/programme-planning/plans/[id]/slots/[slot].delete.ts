// Screen 7: an offered slot taken away.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { requirePlan } from '../../../../../plans'
import { removeSlot, slotRemove } from '../../../../../slots'

export default defineRoute({
  ability: 'programme-planning.plan.manage',
  record: event => ['programme-planning.plan', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: slotRemove,
}, async (event, { input, record, unit }) => {
  await removeSlot(unit, await requirePlan(record!.id), getRouterParam(event, 'slot'), input.version)
  return { removed: true }
})
