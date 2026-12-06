// GV-23.2: the agenda's order after a drag, as the whole list of its items.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { orderInput, orderItems } from '../../../../../meetings/items'
import { requireMeeting } from '../../../../../meetings/rows'

export default defineRoute({
  ability: 'governance.meeting.manage',
  record: event => ['governance.meeting', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: orderInput,
}, async (_event, { input, record, unit }) => {
  await orderItems(unit.view(), await requireMeeting(record!.id), input.ids)
  return { ok: true }
})
