// One funding award (BC-38).
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { requireAward } from '../../../../awards'

export default defineRoute({
  ability: 'budgets.award.manage',
  record: event => ['budgets.award', getRouterParam(event, 'id')],
  rateLimit: 'default',
}, async (_event, { record }) => ({ award: await requireAward(record!.id) }))
