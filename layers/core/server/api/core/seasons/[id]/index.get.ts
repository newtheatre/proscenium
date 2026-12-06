// One season for its record page, with how many productions it has.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { getSeason } from '../../../../programme/service'

export default defineRoute({
  ability: 'core.production.view',
  record: event => ['core.season', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { record }) => ({ season: await getSeason(record!.id) }))
