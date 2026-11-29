// C1 to C6 and B1: a draft call, with its room booking in the same save.
import { defineRoute, requireAbility } from '#kit'
import { callInput } from '../../../../shared/calls'
import { makeCall } from '../../../calls'

export default defineRoute({ ability: 'signed-in', rateLimit: 'write', idempotent: true, input: callInput }, async (_event, { input, unit, actor }) => {
  await requireAbility(actor, 'rehearsals.schedule.manage', ['core.production', input.productionId])
  return makeCall(unit.view(), actor, input)
})
