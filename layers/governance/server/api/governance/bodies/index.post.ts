// GV-01.1: a new body, put last.
import { defineRoute } from '#kit'
import { addBody, bodyInput } from '../../../bodies'

export default defineRoute({
  ability: 'governance.body.manage',
  rateLimit: 'write',
  idempotent: true,
  input: bodyInput,
}, async (_event, { input, unit }) => ({ id: await addBody(unit.view(), input) }))
