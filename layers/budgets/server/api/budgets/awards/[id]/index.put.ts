// Changes a draft award's terms (BC-38).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { awardFields, requireAward, updateAward } from '../../../../awards'

export default defineRoute({
  ability: 'budgets.award.manage',
  record: event => ['budgets.award', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: awardFields,
}, async (_event, { actor, input, record, unit }) => {
  await updateAward(unit.view(), actor, await requireAward(record!.id), input)
  return { awardId: record!.id }
})
