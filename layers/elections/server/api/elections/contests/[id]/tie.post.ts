// EL-10: the lot for the tie the count stopped at, drawn in the app or entered from the room (C5).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { resolveTie, tieInput } from '../../../../count'

export default defineRoute({
  ability: 'elections.election.run',
  record: event => ['elections.contest', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: tieInput,
}, async (_event, { actor, record, input, unit }) => resolveTie(unit.view(), actor, record!.id, input))
