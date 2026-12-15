// Records a closure for the whole theatre, a venue or one space (C-18).
import { defineRoute } from '#kit'
import { createClosure } from '../../../places/closures'
import { closureInput } from '../../../places/closure-input'

export default defineRoute({
  ability: 'core.closure.manage',
  rateLimit: 'write',
  input: closureInput,
}, async (_event, { input, unit, actor }) => {
  return { id: await createClosure(unit, input, actor.accountId ?? null) }
})
