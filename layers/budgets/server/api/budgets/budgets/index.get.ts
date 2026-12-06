// The Budgets list (BC-10): every budget of a finance year with its totals, and the years to choose from.
// "Your budgets" narrows it to those the viewer holds (BC-14), and is all a holder without budget.view sees.
import { z } from 'zod'
import { can, defineRoute, refuse } from '#kit'
import { budgetYears, listBudgets } from '../../../budgets'
import { budgetsHeldBy, holdingSince } from '../../../holders'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default', input: z.object({ year: z.iso.date().optional(), mine: z.stringbool().optional() }) }, async (_event, { input, actor }) => {
  const seesAll = (await can(actor, 'budgets.budget.view')).allowed
  const held = await budgetsHeldBy(actor)
  if (!seesAll && !held.size) refuse('core.access.denied', 'You do not have permission to do this.', { status: 403, remedy: 'Ask an administrator for this permission.' })
  const heldBy = !seesAll || input.mine === true ? { accountId: actor.accountId ?? '', since: await holdingSince() } : undefined
  const years = await budgetYears(heldBy)
  const year = input.year ?? years.current
  const budgets = (await listBudgets({ yearStartsOn: year, heldBy })).filter(b => !heldBy || held.has(b.id))
  return {
    year,
    years: years.years,
    budgets,
    seesAll,
    holdsAny: held.size > 0,
    canManage: (await can(actor, 'budgets.budget.manage')).allowed,
  }
})
