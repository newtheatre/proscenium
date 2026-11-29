// GV-23.1: a new meeting, as a draft only the body's managers see, with the three standard items.
import { defineRoute, requireAbility } from '#kit'
import { createMeeting, meetingInput } from '../../../meetings/write'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'write',
  idempotent: true,
  input: meetingInput,
}, async (_event, { actor, input, unit }) => {
  await requireAbility(actor, 'governance.meeting.manage', ['governance.body', input.bodyId])
  return { id: await createMeeting(unit.view(), actor, input) }
})
