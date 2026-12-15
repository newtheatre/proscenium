// EL-11: the returning officer declares every contest's result at once (D1).
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { requireElection } from '../../../elections'
import { declare } from '../../../results'

export default defineRoute({
  ability: 'elections.election.run',
  record: event => ['elections.election', getRouterParam(event, 'id')],
  rateLimit: 'write',
  idempotent: true,
  input: z.object({}),
}, async (_event, { actor, record, unit }) => {
  await declare(unit.view(), actor, await requireElection(record!.id))
  return { ok: true }
})
