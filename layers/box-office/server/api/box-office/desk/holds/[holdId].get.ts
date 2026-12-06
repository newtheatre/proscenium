// A staff hold the till sells from (BO-36): its performance, part of the house, label and places left.
import { getRouterParam } from 'nuxt/server'
import { defineRoute, refuse, requireAbility } from '#kit'
import { staffHold } from '../../../../staff-holds'

export default defineRoute({
  // Managing holds is asked of the hold's performance, inside.
  ability: 'box-office.order.sell',
  rateLimit: 'default',
}, async (event, { actor }) => {
  const hold = await staffHold(getRouterParam(event, 'holdId', { decode: true })!)
  if (!hold) refuse('box-office.hold.not-found', 'There is no such hold, or nothing is left in it.', { status: 404, remedy: 'Look at the performance\'s holds again.' })
  await requireAbility(actor, 'box-office.hold.manage', ['core.performance', hold.performanceId])
  return { holdId: hold.id, performanceId: hold.performanceId, bandId: hold.bandId, band: hold.band, label: hold.label, held: hold.held }
})
