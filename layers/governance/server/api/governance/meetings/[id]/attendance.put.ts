// GV-23.4, M4: a manager records one person as present, apologies or absent, from the start.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { attendanceInput, recordAttendance } from '../../../../meetings/attendance'
import { requireMeeting } from '../../../../meetings/rows'

export default defineRoute({
  ability: 'governance.meeting.manage',
  record: event => ['governance.meeting', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: attendanceInput,
}, async (_event, { actor, input, record, unit }) => {
  recordAttendance(unit.view(), actor, await requireMeeting(record!.id), input)
  return { ok: true }
})
