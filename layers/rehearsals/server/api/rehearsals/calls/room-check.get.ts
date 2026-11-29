// RH-18 (C6): Spaces' answer for a call's room as the manager types; nothing is booked.
import { defineRoute, requireAbility } from '#kit'
import { roomCheckInput } from '../../../../shared/room-check'
import { checkRoom } from '../../../rooms'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default', input: roomCheckInput }, async (_event, { input, actor }) => {
  await requireAbility(actor, 'rehearsals.schedule.manage', ['core.production', input.productionId])
  return checkRoom(actor, input)
})
