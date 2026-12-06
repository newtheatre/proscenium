// S4 and S19: a production's licences with their terms checked against the performances.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { rightsPage } from '../../../../licences'

export default defineRoute({
  ability: 'productions.licence.view',
  record: event => ['core.production', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { actor, record }) => rightsPage(actor, record!.id))
