// Screen 5 (EL-13): a request to propose or second, for the person asked only.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requireOwnRequest, supportRequestView } from '../../../supporters'

export default defineRoute({
  ability: 'signed-in',
  record: event => ['elections.nomination', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { actor, record }) => supportRequestView(await requireOwnRequest(actor, record!.id)))
