// Changes a draft award's terms (BC-38).
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { awardFields, requireAward, updateAward } from '../../../../awards'

export default defineRoute({
  ability: 'budgets.award.manage',
  record: event => ['budgets.award', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: awardFields,
}, async (_event, { input, record, unit }) => {
  await updateAward(unit.view(), await requireAward(record!.id), input)
  return { awardId: record!.id }
})
