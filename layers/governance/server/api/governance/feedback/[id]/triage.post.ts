// GV-11 (F2, F3): move a report on: acknowledged, forwarded with a link, done or dismissed.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { triageFeedback, triageInput } from '../../../../feedback'

export default defineRoute({
  ability: 'governance.feedback.triage',
  record: event => ['governance.feedback', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: triageInput,
}, async (_event, { actor, input, record, unit }) => {
  triageFeedback(unit.view(), actor, record!.id, input)
  return { ok: true }
})
