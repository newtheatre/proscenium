// GV-23: one meeting, its agenda (reserved items for members only, M8), for managers attendance, and for
// members and managers the minutes' approval state.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { meetingDetail, requireVisible } from '../../../meetings/rows'
import { minutesState } from '../../../meetings/minutes-state'

export default defineRoute({
  ability: 'governance.meeting.view',
  record: event => ['governance.meeting', getRouterParam(event, 'id')],
  rateLimit: 'default',
}, async (_event, { actor, record }) => {
  const { meeting, manage } = await requireVisible(actor, record!.id)
  const detail = await meetingDetail(actor, meeting, manage)
  const minutes = detail.access.member && meeting.minutesDocumentId ? await minutesState(actor, meeting.minutesDocumentId) : null
  return { ...detail, minutes }
})
