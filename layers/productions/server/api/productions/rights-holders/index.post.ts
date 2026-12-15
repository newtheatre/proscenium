// PD-20: a new rights holder.
import { defineRoute } from '#kit'
import { addHolder, holderInput } from '../../../rights-holders'

export default defineRoute({ ability: 'productions.licence.manage', rateLimit: 'write', idempotent: true, input: holderInput }, async (_event, { input, unit }) => {
  return { id: addHolder(unit.view(), input) }
})
