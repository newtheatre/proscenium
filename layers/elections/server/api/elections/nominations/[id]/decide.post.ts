// EL-06: the returning officer marks a nomination valid, or rejected with a reason for the nominee (N5).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { decideInput } from '../../../../input'
import { decide, requireNomination } from '../../../../nominations'

export default defineRoute({
  ability: 'elections.election.run',
  record: event => ['elections.nomination', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: decideInput,
}, async (_event, { actor, record, input, unit }) => {
  await decide(unit.view(), actor, await requireNomination(record!.id), input)
  return { ok: true }
})
