// Part 3: cancel an election not yet final, with a reason shown on its public page.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { cancelElection, requireElection } from '../../../elections'
import { cancelInput } from '../../../input'

export default defineRoute({
  ability: 'elections.election.manage',
  record: event => ['elections.election', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: cancelInput,
}, async (_event, { input, record, unit }) => {
  cancelElection(unit.view(), await requireElection(record!.id), input.reason)
  return { ok: true }
})
