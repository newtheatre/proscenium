// One request to spend, for its own page: whoever asked, a holder of its budget, or the treasurer.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { requestView, requireRequest } from '../../../../requests'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (event, { actor }) => {
  return requestView(actor, await requireRequest(getRouterParam(event, 'id')))
})
