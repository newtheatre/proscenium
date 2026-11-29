// S2 and S16: the production's tasks and milestones, with what the viewer may do.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { taskPage } from '../../../../task-views'

export default defineRoute({
  ability: 'productions.task.view',
  record: event => ['core.production', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { actor, record }) => taskPage(actor, record!.id))
