// Deletes a draft award (BC-38); an offered one is withdrawn instead.
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { removeAward, requireAward } from '../../../../awards'

export default defineRoute({
  ability: 'budgets.award.manage',
  record: event => ['budgets.award', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: z.object({}).strict(),
}, async (_event, { record, unit }) => {
  removeAward(unit.view(), await requireAward(record!.id))
  return { awardId: record!.id }
})
