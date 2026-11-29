// B2: a call's kind, time, room or place, title and notes; its room booking moves with it.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { callChange } from '../../../../../shared/calls'
import { changeCall, requireCall } from '../../../../calls'

export default defineRoute({
  ability: 'rehearsals.schedule.manage',
  record: event => ['rehearsals.call', getRouterParam(event, 'id')],
  rateLimit: 'write',
  idempotent: true,
  input: callChange,
}, async (event, { input, unit, actor }) => changeCall(unit.view(), actor, await requireCall(getRouterParam(event, 'id')!), input))
