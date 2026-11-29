// EL-02: a contest on the ballot paper: seats for a position named in free text, or a motion.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { addContest } from '../../../contests'
import { requireElection } from '../../../elections'
import { contestInput } from '../../../input'

export default defineRoute({
  ability: 'elections.election.manage',
  record: event => ['elections.election', getRouterParam(event, 'id')],
  rateLimit: 'write',
  idempotent: true,
  input: contestInput,
}, async (_event, { input, record, unit }) => ({ id: await addContest(unit.view(), await requireElection(record!.id), input) }))
