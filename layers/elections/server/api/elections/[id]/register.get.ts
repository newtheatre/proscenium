// Screen 14c: the register's changes by number, for officials; the turnout is on the election itself.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { requireElection } from '../../../elections'
import { registerChanges } from '../../../register'

export default defineRoute({
  ability: 'elections.count.view',
  record: event => ['elections.election', getRouterParam(event, 'id')],
  rateLimit: 'default',
}, async (_event, { record }) => registerChanges((await requireElection(record!.id)).id))
