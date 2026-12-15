// PP-12 and rule P2: a pencil moved to another space or start, keeping its length.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { movePencil } from '../../../../../pencils'
import { moveInput } from '../../../../../placements'
import { requirePlan } from '../../../../../plans'

export default defineRoute({
  ability: 'programme-planning.placement.manage',
  record: event => ['programme-planning.plan', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: moveInput,
}, async (event, { input, record, unit }) => {
  await movePencil(unit, await requirePlan(record!.id), getRouterParam(event, 'pencil'), input)
  return { moved: true }
})
