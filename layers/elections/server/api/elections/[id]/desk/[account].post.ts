// EL-27, B8: mark one person voted in person before they are handed a paper.
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { requireElection } from '../../../../elections'
import { handOver } from '../../../../meeting'

export default defineRoute({
  ability: 'elections.register.check-in',
  record: event => ['elections.election', getRouterParam(event, 'id')],
  rateLimit: 'write',
  idempotent: true,
  input: z.object({}),
}, async (event, { record, unit }) => {
  await handOver(unit.view(), await requireElection(record!.id), getRouterParam(event, 'account')!)
  return { ok: true }
})
