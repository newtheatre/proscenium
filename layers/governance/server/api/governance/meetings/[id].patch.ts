// GV-23.1, M1: change a meeting before it is held; once the agenda is out, moving it tells everyone sent it.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { requireMeeting } from '../../../meetings/rows'
import { changeMeeting, meetingPatch } from '../../../meetings/write'

export default defineRoute({
  ability: 'governance.meeting.manage',
  record: event => ['governance.meeting', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: meetingPatch,
}, async (_event, { input, record, unit }) => {
  await changeMeeting(unit.view(), await requireMeeting(record!.id), input)
  return { ok: true }
})
