// The breakdown (RH-08, RH-09, screen P3): units, who is in each, and the team to choose from.
import { getRouterParam } from 'h3'
import { can, defineRoute } from '#kit'
import { breakdownOf } from '../../../../../units'

export default defineRoute({
  ability: 'rehearsals.schedule.view',
  record: event => ['core.production', getRouterParam(event, 'id')],
  rateLimit: 'default',
}, async (event, { actor }) => {
  const productionId = getRouterParam(event, 'id')!
  const canManage = !!(await can(actor, 'rehearsals.schedule.manage', ['core.production', productionId])).allowed
  return { ...await breakdownOf(productionId), canManage }
})
