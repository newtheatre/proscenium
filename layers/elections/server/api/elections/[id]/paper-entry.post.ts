// C1: the returning officer marks paper entry finished, so the count can begin.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { requireElection } from '../../../elections'
import { finishPaperEntry } from '../../../paper'

export default defineRoute({
  ability: 'elections.election.run',
  record: event => ['elections.election', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: z.object({}),
}, async (_event, { record, unit }) => {
  await finishPaperEntry(unit.view(), await requireElection(record!.id))
  return { ok: true }
})
