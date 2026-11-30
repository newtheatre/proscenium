// PP-16 and rule W11: a soft warning acknowledged with an optional note, or the acknowledgement withdrawn.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { acknowledge, acknowledgeInput } from '../../../../acknowledgements'
import { requirePlan } from '../../../../plans'

export default defineRoute({
  ability: 'programme-planning.placement.manage',
  record: event => ['programme-planning.plan', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: acknowledgeInput,
}, async (_event, { input, record, unit, actor }) => ({ acknowledgementId: acknowledge(unit, await requirePlan(record!.id), input, actor) }))
