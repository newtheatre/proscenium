// E5: take a contest off the paper before voting opens (a draft's is deleted).
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { requireContest, withdrawContest } from '../../../../contests'
import { requireElection } from '../../../../elections'

export default defineRoute({
  ability: 'elections.election.manage',
  record: event => ['elections.contest', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: z.object({}),
}, async (_event, { record, unit }) => {
  const contest = await requireContest(record!.id)
  withdrawContest(unit.view(), await requireElection(contest.electionId), contest)
  return { ok: true }
})
