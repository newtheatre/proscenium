// PD-01: a new position, at the end of its department.
import { defineRoute } from '#kit'
import { addPosition, positionInput } from '../../../positions'

export default defineRoute({ ability: 'productions.position.manage', rateLimit: 'write', idempotent: true, input: positionInput }, async (_event, { input, unit }) => {
  return { id: await addPosition(unit.view(), input) }
})
