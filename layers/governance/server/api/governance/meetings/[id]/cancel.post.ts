// GV-23.8, M7: cancel a meeting not yet held, with a reason; everyone sent the agenda is told.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requireMeeting } from '../../../../meetings/rows'
import { cancelInput, cancelMeeting } from '../../../../meetings/write'

export default defineRoute({
  ability: 'governance.meeting.manage',
  record: event => ['governance.meeting', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: cancelInput,
}, async (_event, { input, record, unit }) => {
  await cancelMeeting(unit.view(), await requireMeeting(record!.id), input)
  return { ok: true }
})
