// EL-02, E5: change a draft, or a scheduled election before its first stage begins.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requireElection, updateElection } from '../../elections'
import { electionInput } from '../../input'

export default defineRoute({
  ability: 'elections.election.manage',
  record: event => ['elections.election', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: electionInput,
}, async (_event, { input, record, unit }) => {
  await updateElection(unit.view(), await requireElection(record!.id), input)
  return { ok: true }
})
