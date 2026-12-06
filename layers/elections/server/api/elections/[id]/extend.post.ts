// EL-23: the returning officer extends voting with a reason (rule E7).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requireElection } from '../../../elections'
import { extendVoting } from '../../../extend'
import { extendInput } from '../../../input'

export default defineRoute({
  ability: 'elections.election.run',
  record: event => ['elections.election', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: extendInput,
}, async (_event, { input, record, unit }) => {
  await extendVoting(unit.view(), await requireElection(record!.id), input)
  return { ok: true }
})
