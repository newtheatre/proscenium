// Makes a space bookable, or adds a resource such as a van or a piano (SP-05, SP-10, SP-11), or one
// that is another module's record, such as an inventory item (SP-49).
import { defineRoute } from '#kit'
import { addBookable, addOriginBookable } from '../../../setup'
import { newBookable } from '../../../inputs'

export default defineRoute({
  ability: 'spaces.bookable.manage',
  rateLimit: 'write',
  idempotent: true,
  input: newBookable,
}, async (_event, { input, unit }) => ({ bookableId: 'origin' in input ? await addOriginBookable(unit.view(), input) : addBookable(unit.view(), input) }))
