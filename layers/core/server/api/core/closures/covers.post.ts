// The scheduled performances a closure would cover, listed before it is saved (C-18). Writes nothing.
import { defineRoute } from '#kit'
import { closureCovers } from '../../../places/closures'
import { closureInput } from '../../../places/closure-input'

export default defineRoute({
  ability: 'core.closure.manage',
  rateLimit: 'default',
  input: closureInput,
}, async (_event, { input }) => closureCovers(input))
