// PP-18 and rule P5: an accepted entry added to another performance's line-up, against the board's version (P8).
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { addToLineUp, lineUpInput } from '../../../../line-ups'
import { requirePlan } from '../../../../plans'

export default defineRoute({
  ability: 'programme-planning.placement.manage',
  record: event => ['programme-planning.plan', getRouterParam(event, 'id')],
  rateLimit: 'write',
  idempotent: true,
  input: lineUpInput,
}, async (_event, { input, record, unit }) => ({ itemId: await addToLineUp(unit, await requirePlan(record!.id), input) }))
