// The committee posts a report is pinned to, and those it could be pinned to (REP-26).
import { z } from 'zod'
import { defineRoute } from '#kit'
import { pinsOf } from '../../../pins'

export default defineRoute({
  ability: 'reports.report.manage',
  rateLimit: 'default',
  input: z.object({ report: z.string().min(1).max(200) }), // not-policy: a report id or key
}, async (_event, { actor, input }) => pinsOf(input.report, actor))
