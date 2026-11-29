// GV-23.2: an item added at the end of the agenda, until the meeting is held.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { addItem, itemInput } from '../../../../meetings/items'
import { requireMeeting } from '../../../../meetings/rows'

export default defineRoute({
  ability: 'governance.meeting.manage',
  record: event => ['governance.meeting', getRouterParam(event, 'id')],
  rateLimit: 'write',
  idempotent: true,
  input: itemInput,
}, async (_event, { input, record, unit }) => ({ id: await addItem(unit.view(), await requireMeeting(record!.id), input) }))
