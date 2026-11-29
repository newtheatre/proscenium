// EL-02: a draft election with its timetable; the electorate defaults from the setting.
import { defineRoute } from '#kit'
import { createElection } from '../../elections'
import { electionInput } from '../../input'

export default defineRoute({
  ability: 'elections.election.manage',
  rateLimit: 'write',
  idempotent: true,
  input: electionInput,
}, async (_event, { actor, input, unit }) => ({ id: await createElection(unit.view(), actor, input) }))
