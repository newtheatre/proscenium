// EL-04: the returning officer publishes the notice and the clock takes over (E1 to E4).
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { requireElection } from '../../../elections'
import { publishNotice } from '../../../timetable'

export default defineRoute({
  ability: 'elections.election.run',
  record: event => ['elections.election', getRouterParam(event, 'id')],
  rateLimit: 'write',
  idempotent: true,
  input: z.object({}),
}, async (_event, { actor, record, unit }) => {
  await publishNotice(unit.view(), actor, await requireElection(record!.id))
  return { ok: true }
})
