// PP-05 and PP-06, rule U2: what publishing will schedule, what stops it, and what it makes public.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { requirePlan } from '../../../../plans'
import { reviewOf } from '../../../../publish'

export default defineRoute({
  ability: 'programme-planning.plan.manage',
  record: event => ['programme-planning.plan', getRouterParam(event, 'id')],
  rateLimit: 'default',
}, async (_event, { record, actor }) => reviewOf(await requirePlan(record!.id), actor))
