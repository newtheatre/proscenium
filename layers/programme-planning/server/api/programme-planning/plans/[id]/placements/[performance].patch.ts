// PP-04 and rule P6: a draft placement moved to another space or start, keeping its length.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { move, moveInput } from '../../../../../placements'
import { requirePlan } from '../../../../../plans'

export default defineRoute({
  ability: 'programme-planning.placement.manage',
  record: event => ['programme-planning.plan', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: moveInput,
}, async (event, { input, record, unit }) => move(unit, await requirePlan(record!.id), getRouterParam(event, 'performance', { decode: true }), input))
