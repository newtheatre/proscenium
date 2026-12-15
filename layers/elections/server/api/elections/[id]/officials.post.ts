// EL-03: appoint a returning officer, deputy, scrutineer or teller; E1 refuses a returning officer who stands.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { requireElection } from '../../../elections'
import { appointInput, appointOfficial } from '../../../officials'

export default defineRoute({
  ability: 'elections.election.manage',
  record: event => ['elections.election', getRouterParam(event, 'id')],
  rateLimit: 'write',
  idempotent: true,
  input: appointInput,
}, async (_event, { actor, input, record, unit }) => ({ id: await appointOfficial(unit.view(), actor, await requireElection(record!.id), input) }))
