// S2 and S16: the production's tasks and milestones, with what the viewer may do.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { taskPage } from '../../../../task-views'

export default defineRoute({
  ability: 'productions.task.view',
  record: event => ['core.production', getRouterParam(event, 'id')],
  rateLimit: 'default',
}, async (_event, { actor, record }) => taskPage(actor, record!.id))
