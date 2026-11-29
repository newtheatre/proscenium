// GV-23.3, M2, M3: send the agenda to the body's holders today, with a reason when it is late.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { agendaInput, sendAgenda } from '../../../../meetings/agenda'
import { requireMeeting } from '../../../../meetings/rows'

export default defineRoute({
  ability: 'governance.meeting.manage',
  record: event => ['governance.meeting', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: agendaInput,
}, async (_event, { input, record, unit }) => {
  await sendAgenda(unit.view(), await requireMeeting(record!.id), input)
  return { ok: true }
})
