// U8: a closed plan reopened, published again if it ever was. One whose season is over closes again on the next nightly run.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { reopenPlan } from '../../../../closing'
import { requirePlan } from '../../../../plans'

export default defineRoute({
  ability: 'programme-planning.plan.manage',
  record: event => ['programme-planning.plan', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: z.object({}),
}, async (_event, { record, unit }) => {
  reopenPlan(unit, await requirePlan(record!.id))
  return { reopened: true }
})
