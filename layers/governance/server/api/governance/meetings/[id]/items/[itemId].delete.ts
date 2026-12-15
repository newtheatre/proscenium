// GV-23.2: an item taken off the agenda, until the meeting is held.
import { getRouterParam } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { removeItem } from '../../../../../meetings/items'
import { requireMeeting } from '../../../../../meetings/rows'

export default defineRoute({
  ability: 'governance.meeting.manage',
  record: event => ['governance.meeting', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: z.object({}),
}, async (event, { record, unit }) => {
  await removeItem(unit.view(), await requireMeeting(record!.id), getRouterParam(event, 'itemId') ?? '')
  return { ok: true }
})
