// Publishes every draft shift of the ticked performances together, from the Rota page (FH-07): one
// unit, so either all are published or none, and volunteers get one message for the lot.
import { z } from 'zod'
import { defineRoute } from '#kit'
import { draftsOf } from '../../../shifts'
import { publishShifts } from '../../../rota'
import { performanceIds } from '../../../inputs'

export default defineRoute({
  ability: 'front-of-house.shift.manage',
  rateLimit: 'write',
  idempotent: true,
  input: z.object({ performanceIds }).strict(),
}, async (_event, { input, unit }) => {
  const drafts = await draftsOf(input.performanceIds)
  await publishShifts(unit.view(), drafts)
  return { published: drafts.length, performances: new Set(drafts.map(s => s.performanceId)).size }
})
