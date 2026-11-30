// Screen 5 (EL-13): a request to propose or second, for the person asked only.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { requireOwnRequest, supportRequestView } from '../../../supporters'

export default defineRoute({
  ability: 'signed-in',
  record: event => ['elections.nomination', getRouterParam(event, 'id')],
  rateLimit: 'default',
}, async (_event, { actor, record }) => supportRequestView(await requireOwnRequest(actor, record!.id)))
