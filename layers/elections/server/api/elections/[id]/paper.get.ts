// Screen 6: the ballot paper, for someone entitled to vote now who has not voted (R2, EL-18).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requireElection } from '../../../elections'
import { paperFor } from '../../../voting'

export default defineRoute({
  ability: 'signed-in',
  record: event => ['elections.election', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { actor, record }) => paperFor(actor, await requireElection(record!.id)))
