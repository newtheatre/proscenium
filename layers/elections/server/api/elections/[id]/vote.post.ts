// EL-08: cast the paper once. Not kit-idempotent: the kit would keep the body's hash and the reply
// with the voter and the time. A retry is refused by the register guard instead (B1, B5).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requireElection } from '../../../elections'
import { cast, castInput } from '../../../voting'

export default defineRoute({
  ability: 'signed-in',
  record: event => ['elections.election', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: castInput,
}, async (_event, { actor, record, input, unit }) => cast(unit.view(), actor, await requireElection(record!.id), input))
