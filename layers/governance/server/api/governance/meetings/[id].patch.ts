// GV-23.1, M1: change a meeting before it is held; once the agenda is out, moving it tells everyone sent it.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requireMeeting } from '../../../meetings/rows'
import { changeMeeting, meetingPatch } from '../../../meetings/write'

export default defineRoute({
  ability: 'governance.meeting.manage',
  record: event => ['governance.meeting', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: meetingPatch,
}, async (_event, { input, record, unit }) => {
  await changeMeeting(unit.view(), await requireMeeting(record!.id), input)
  return { ok: true }
})
