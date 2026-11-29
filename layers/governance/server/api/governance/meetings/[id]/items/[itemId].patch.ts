// GV-23.2: an agenda item's title, presenter, notes or reserved mark, until the meeting is held.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { changeItem, itemPatch } from '../../../../../meetings/items'
import { requireMeeting } from '../../../../../meetings/rows'

export default defineRoute({
  ability: 'governance.meeting.manage',
  record: event => ['governance.meeting', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: itemPatch,
}, async (event, { input, record, unit }) => {
  await changeItem(unit.view(), await requireMeeting(record!.id), getRouterParam(event, 'itemId') ?? '', input)
  return { ok: true }
})
