// PP-04 and rule P3: an accepted entry placed in a space as a draft performance, against the board's version (P8).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { place, placeInput } from '../../../../placements'
import { requirePlan } from '../../../../plans'

export default defineRoute({
  ability: 'programme-planning.placement.manage',
  record: event => ['programme-planning.plan', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: placeInput,
}, async (_event, { input, record, unit }) => ({ performanceId: await place(unit, await requirePlan(record!.id), input) }))
