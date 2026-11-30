// One booking, for its booker or for whoever may see any booking here.
import { getRouterParam } from 'h3'
import { can, defineRoute } from '#kit'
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
  return { booking: { ...booking, links: await bookingLinks([id], actor) }, own: booking.bookedFor === actor.accountId, manage }
})
