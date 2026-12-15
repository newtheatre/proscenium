// GV-11: the feedback queue, new reports first, with each report's context. Reading it is audited.
import { z } from 'zod'
import { defineRoute } from '#kit'
import { FEEDBACK_STATES } from '../../../../shared/governance'
import { feedbackQueue } from '../../../feedback'

export default defineRoute({
  ability: 'governance.feedback.triage',
  rateLimit: 'default',
  input: z.object({ state: z.enum(FEEDBACK_STATES).optional() }),
}, async (_event, { input }) => ({ reports: await feedbackQueue(input.state) }))
