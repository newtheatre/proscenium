// A published call is cancelled with a note, and its room booking with it (B3).
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { cancelInput } from '../../../../../shared/calls'
import { cancelCall, requireCall } from '../../../../calls'

export default defineRoute({
  ability: 'rehearsals.schedule.manage',
  record: event => ['rehearsals.call', getRouterParam(event, 'id')],
  rateLimit: 'write',
  idempotent: true,
  input: cancelInput,
}, async (event, { input, unit, actor }) => {
  await cancelCall(unit.view(), actor, await requireCall(getRouterParam(event, 'id')!), input.note)
  return { cancelled: true }
})
