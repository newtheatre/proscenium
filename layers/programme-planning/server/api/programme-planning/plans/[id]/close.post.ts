// U8: a plan closed by hand; its board takes no more changes until it is reopened.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { closePlan } from '../../../../closing'
import { requirePlan } from '../../../../plans'

export default defineRoute({
  ability: 'programme-planning.plan.manage',
  record: event => ['programme-planning.plan', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: z.object({}),
}, async (_event, { record, unit }) => {
  closePlan(unit, await requirePlan(record!.id))
  return { closed: true }
})
