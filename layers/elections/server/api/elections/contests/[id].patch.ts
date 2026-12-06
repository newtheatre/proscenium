// EL-02, E5: change a contest until voting opens.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requireContest, updateContest } from '../../../contests'
import { requireElection } from '../../../elections'
import { contestInput } from '../../../input'

export default defineRoute({
  ability: 'elections.election.manage',
  record: event => ['elections.contest', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: contestInput,
}, async (_event, { input, record, unit }) => {
  const contest = await requireContest(record!.id)
  await updateContest(unit.view(), await requireElection(contest.electionId), contest, input)
  return { ok: true }
})
