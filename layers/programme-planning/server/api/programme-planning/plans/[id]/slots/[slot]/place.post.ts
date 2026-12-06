// PP-17 and rule P4: an accepted entry dropped on an offered slot, against the board's version (P8).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requirePlan } from '../../../../../../plans'
import { placeInSlot, slotPlaceInput } from '../../../../../../slots'

export default defineRoute({
  ability: 'programme-planning.placement.manage',
  record: event => ['programme-planning.plan', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: slotPlaceInput,
}, async (event, { input, record, unit }) => ({ performanceIds: await placeInSlot(unit, await requirePlan(record!.id), getRouterParam(event, 'slot', { decode: true }), input) }))
