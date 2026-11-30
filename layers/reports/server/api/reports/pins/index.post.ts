// Pins a report about the whole theatre to a committee post, for its handover pack (REP-26, rule D5).
import { z } from 'zod'
import { defineRoute } from '#kit'
import { addPin } from '../../../pins'

export default defineRoute({
  ability: 'reports.report.manage',
  rateLimit: 'default',
  input: z.object({ report: z.string().min(1).max(200), postId: z.string().min(1).max(64) }).strict(), // not-policy: a report id or key, and an id
}, async (_event, { actor, input, unit }) => addPin(unit.view(), actor, input))
