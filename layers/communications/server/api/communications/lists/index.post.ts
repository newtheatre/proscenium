// COM-01: a new list on one side, with how people join it and why they are on it.
import { defineRoute } from '#kit'
import { listInput } from '../../../inputs'
import { createList } from '../../../lists'

export default defineRoute({ ability: 'communications.list.manage', rateLimit: 'write', idempotent: true, input: listInput }, async (_event, { input, unit }) => ({ listId: await createList(unit, input) }))
