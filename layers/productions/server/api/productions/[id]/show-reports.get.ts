// S5: each performance of the production and its report's state.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { reportsOfProduction } from '../../../show-reports'

export default defineRoute({
  ability: 'productions.report.view',
  record: event => ['core.production', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { record }) => ({ rows: await reportsOfProduction(record!.id) }))
