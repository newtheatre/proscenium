// GV-07.1: a new document in the register, with no version yet (a draft).
import { defineRoute } from '#kit'
import { createDocument, documentInput } from '../../../register/documents'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'write',
  idempotent: true,
  input: documentInput,
}, async (_event, { actor, input, unit }) => ({ id: await createDocument(unit.view(), actor, input) }))
