// One booking, for its booker or for whoever may see any booking here.
import { getRouterParam } from 'h3'
import { can, defineRoute, nowMs } from '#kit'
import { bookerFlag } from '../../../../booker'
import { bookingLinks } from '../../../../links'
import { bookingView } from '../../../../reading'

export default defineRoute({
  ability: 'spaces.booking.view',
  record: event => ['spaces.booking', getRouterParam(event, 'id')],
  rateLimit: 'default',
}, async (event, { actor }) => {
  const id = getRouterParam(event, 'id')!
  const booking = await bookingView(id)
  const manage = (await can(actor, 'spaces.booking.manage', ['spaces.booking', id])).allowed
  // L7: staff see when the booker of a booking still to come is suspended or holds no standing.
  const live = manage && ['requested', 'confirmed'].includes(booking.state) && booking.endsAt > nowMs()
  return { booking: { ...booking, links: await bookingLinks([id], actor) }, own: booking.bookedFor === actor.accountId, manage, bookerFlag: live ? await bookerFlag(booking.bookedFor) : null }
})
