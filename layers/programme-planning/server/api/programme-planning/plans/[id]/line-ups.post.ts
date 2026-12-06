// PP-18 and rule P5: an accepted entry added to another performance's line-up, or a candidate pencilled into it (P8).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { joinLineUp, lineUpInput } from '../../../../line-ups'
import { requirePlan } from '../../../../plans'

export default defineRoute({
  ability: 'programme-planning.placement.manage',
  record: event => ['programme-planning.plan', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: lineUpInput,
}, async (_event, { input, record, unit }) => joinLineUp(unit, await requirePlan(record!.id), input))
