// GV-23: one meeting, its agenda (reserved items for members only, M8) and, for managers, attendance.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { meetingDetail, requireVisible } from '../../../meetings/rows'

export default defineRoute({
  ability: 'governance.meeting.view',
  record: event => ['governance.meeting', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { actor, record }) => {
  const { meeting, manage } = await requireVisible(actor, record!.id)
  return meetingDetail(actor, meeting, manage)
})
