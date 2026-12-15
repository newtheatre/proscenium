// Undoes a planner removing an entry they added for someone they still plan for (A3, A8).
import { defineRoute } from '#kit'
import { restoreOnBehalf } from '../../../on-behalf'
import { removedInput } from '../../../inputs'

export default defineRoute({ ability: 'availability.entry.on-behalf', rateLimit: 'write', input: removedInput }, async (_event, { actor, input, unit }) => {
  await restoreOnBehalf(unit.view(), actor, input)
  return { restored: true }
})
