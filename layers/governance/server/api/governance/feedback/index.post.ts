// GV-10 (F1): send a report from a staff screen. Anybody signed in may: the button shows only in the
// shells the theatre chose, and a day's reports per person are limited.
import { getHeader } from 'h3'
import { defineRoute } from '#kit'
import { feedbackInput, sendFeedback } from '../../../feedback'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'write',
  idempotent: true,
  input: feedbackInput,
}, async (event, { actor, input, unit }) => ({ id: await sendFeedback(unit.view(), actor, input, getHeader(event, 'user-agent') ?? null) }))
