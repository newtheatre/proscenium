// One booking, for its booker or for whoever may see any booking here.
import { getRouterParam } from 'nuxt/server'
import { can, defineRoute, nowMs } from '#kit'
import { bookerFlag } from '../../../../booker'
import { bookingLinks } from '../../../../links'
import { bookingView } from '../../../../reading'

export default defineRoute({
  ability: 'spaces.booking.view',
  record: event => ['spaces.booking', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (event, { actor }) => {
  const id = getRouterParam(event, 'id', { decode: true })!
  const booking = await bookingView(id)
  const manage = (await can(actor, 'spaces.booking.manage', ['spaces.booking', id])).allowed
  // L7: staff see when the booker of a booking still to come is suspended or holds no standing.
  const live = manage && ['requested', 'confirmed'].includes(booking.state) && booking.endsAt > nowMs()
  // A request can be decided here as well as from the list of requests; never by the person it is for (A2).
  const decide = booking.state === 'requested' && (await can(actor, 'spaces.booking.decide', ['spaces.booking', id])).allowed
  return { booking: { ...booking, links: await bookingLinks([id], actor) }, own: booking.bookedFor === actor.accountId, manage, decide, bookerFlag: live ? await bookerFlag(booking.bookedFor) : null }
})
