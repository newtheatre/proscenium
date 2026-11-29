// The breakdown (RH-08, RH-09, screen P3): units, who is in each, and the team to choose from; for a
// manager, the call kinds still in use too, for the planner's call editor (P2).
import { getRouterParam } from 'h3'
import { can, defineRoute } from '#kit'
import { kindsWithPurposes } from '../../../../../kinds'
import { breakdownOf } from '../../../../../units'

export default defineRoute({
  ability: 'rehearsals.schedule.view',
  record: event => ['core.production', getRouterParam(event, 'id')],
  rateLimit: 'default',
}, async (event, { actor }) => {
  const productionId = getRouterParam(event, 'id')!
  const canManage = !!(await can(actor, 'rehearsals.schedule.manage', ['core.production', productionId])).allowed
  const kinds = canManage ? (await kindsWithPurposes()).kinds.filter(k => !k.retired).map(k => ({ id: k.id, label: k.label })) : []
  return { ...await breakdownOf(productionId), canManage, kinds }
})
