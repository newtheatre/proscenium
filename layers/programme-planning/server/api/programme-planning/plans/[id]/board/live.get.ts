// P8: the pass an open board uses to hear that someone else changed the plan.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requirePlan } from '../../../../../plans'
import { boardPass } from '../../../../../live'

export default defineRoute({
  ability: 'programme-planning.plan.view',
  record: event => ['programme-planning.plan', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { record, actor }) => {
  const plan = await requirePlan(record!.id)
  return { grant: actor.accountId ? await boardPass(plan.id, actor.accountId) : null }
})
