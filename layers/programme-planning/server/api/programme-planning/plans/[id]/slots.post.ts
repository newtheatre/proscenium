// Screen 8: a new offered slot.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requirePlan } from '../../../../plans'
import { addSlot, slotInput } from '../../../../slots'

export default defineRoute({
  ability: 'programme-planning.plan.manage',
  record: event => ['programme-planning.plan', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: slotInput,
}, async (_event, { input, record, unit }) => ({ slotId: await addSlot(unit, await requirePlan(record!.id), input) }))
