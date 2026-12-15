// PP-12: a pencil rubbed out.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { removePencil } from '../../../../../pencils'
import { removeInput } from '../../../../../placements'
import { requirePlan } from '../../../../../plans'

export default defineRoute({
  ability: 'programme-planning.placement.manage',
  record: event => ['programme-planning.plan', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: removeInput,
}, async (event, { input, record, unit }) => {
  await removePencil(unit, await requirePlan(record!.id), getRouterParam(event, 'pencil'), input.version)
  return { removed: true }
})
