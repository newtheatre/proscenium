// EL-26: a final result whose subject was off when it became final is applied later, once.
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { applyLater } from '../../../../subjects'

export default defineRoute({
  ability: 'elections.election.run',
  record: event => ['elections.result', getRouterParam(event, 'id')],
  rateLimit: 'write',
  idempotent: true,
  input: z.object({}),
}, async (_event, { actor, record, unit }) => {
  await applyLater(unit.view(), actor, record!.id)
  return { ok: true }
})
