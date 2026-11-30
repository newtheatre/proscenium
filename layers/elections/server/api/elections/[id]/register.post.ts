// EL-20: let in someone the electorate misses, or strike someone off, with a reason, until voting closes.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { requireElection } from '../../../elections'
import { registerInput } from '../../../input'
import { changeRegister } from '../../../register'

export default defineRoute({
  ability: 'elections.election.run',
  record: event => ['elections.election', getRouterParam(event, 'id')],
  rateLimit: 'write',
  idempotent: true,
  input: registerInput,
}, async (_event, { actor, record, input, unit }) => {
  await changeRegister(unit.view(), actor, await requireElection(record!.id), input)
  return { ok: true }
})
