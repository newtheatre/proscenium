// A new funding award, drafted until it is offered (BC-38).
import { defineRoute } from '#kit'
import { awardFields, createAward } from '../../../awards'

export default defineRoute({ ability: 'budgets.award.manage', rateLimit: 'write', idempotent: true, input: awardFields }, async (_event, { actor, input, unit }) => (
  { awardId: await createAward(unit.view(), actor, input) }
))
