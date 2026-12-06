// Screen 15: a contest's latest count, every stage, for its officials before declaration.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { countView } from '../../../../count'

export default defineRoute({
  ability: 'elections.count.view',
  record: event => ['elections.contest', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { record }) => ({ count: await countView(record!.id) }))
