// M3: someone added to the list after the agenda went out, such as a holder whose term starts later.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { addAttendee, attendeeInput } from '../../../../meetings/attendance'
import { requireMeeting } from '../../../../meetings/rows'

export default defineRoute({
  ability: 'governance.meeting.manage',
  record: event => ['governance.meeting', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: attendeeInput,
}, async (_event, { actor, input, record, unit }) => {
  await addAttendee(unit.view(), actor, await requireMeeting(record!.id), input.accountId)
  return { ok: true }
})
