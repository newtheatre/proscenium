// One engagement for its staff page (part 5): the outline, its production and its history.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { engagementDetail } from '../../../../views'

export default defineRoute({
  ability: 'companies.engagement.view',
  record: event => ['companies.engagement', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { actor, record }) => engagementDetail(actor, record!.id))
