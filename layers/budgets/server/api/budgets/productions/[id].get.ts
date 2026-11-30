// A production's Budget tab and fact (BC-11): its budget's totals and lines, income from tickets and
// the bar to date, and whether it is offered for closing; or none, with whether one can be made.
import { getRouterParam } from 'nuxt/server'
import { can, defineRoute } from '#kit'
import { productionBudget } from '../../../production'

export default defineRoute({ ability: 'budgets.budget.view', rateLimit: 'default' }, async (event, { actor }) => ({
  ...(await productionBudget(getRouterParam(event, 'id', { decode: true }) ?? '') ?? { budget: null }),
  canManage: (await can(actor, 'budgets.budget.manage')).allowed,
}))
