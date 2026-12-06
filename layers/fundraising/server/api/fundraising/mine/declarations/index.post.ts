// Add Gift Aid to my gifts (A1, FR-23a): an enduring declaration made from Your giving, on the strength of
// a received gift of the donor's that it covers (ruling 12).
import { defineRoute } from '#kit'
import { declarationFields } from '../../../../declarations'
import { declareMine } from '../../../../mine'

export default defineRoute({ ability: 'signed-in', rateLimit: 'write', idempotent: true, input: declarationFields }, async (_event, { input, unit, actor }) => {
  await declareMine(unit.view(), actor, input)
  return { added: true }
})
